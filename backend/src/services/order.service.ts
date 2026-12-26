
import { createHmac, timingSafeEqual } from "node:crypto";

import {
  CartStatus,
  FulfillmentStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from "@prisma/client";

import { prisma } from "./prisma";

export class CheckoutError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "CheckoutError";
    this.statusCode = statusCode;
  }
}

const BASE_DELIVERY_FEE = 15;
const PER_KM_FEE = 5;
const MAX_DELIVERY_DISTANCE_KM = 25;

type CheckoutInput = {
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
};

function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const latitudeDifference = toRadians(lat2 - lat1);
  const longitudeDifference = toRadians(lng2 - lng1);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(longitudeDifference / 2) ** 2;

  return (
    earthRadiusKm *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

function calculateDeliveryFee(distanceKm: number): Prisma.Decimal {
  const roundedDistance = Math.ceil(distanceKm);

  return new Prisma.Decimal(
    BASE_DELIVERY_FEE + roundedDistance * PER_KM_FEE,
  );
}

// ======================================================
// CREATE COD ORDER
// One combined customer order with separate restaurant
// fulfilments and one COD payment.
// ======================================================

export async function createCodOrder(
  userId: string,
  input: CheckoutInput,
) {
  const address = input.deliveryAddress.trim();

  if (!address || address.length < 5 || address.length > 500) {
    throw new CheckoutError("Please provide a valid delivery address.");
  }

  if (
    !Number.isFinite(input.deliveryLat) ||
    input.deliveryLat < -90 ||
    input.deliveryLat > 90 ||
    !Number.isFinite(input.deliveryLng) ||
    input.deliveryLng < -180 ||
    input.deliveryLng > 180
  ) {
    throw new CheckoutError("Please provide valid delivery coordinates.");
  }

  return prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findFirst({
      where: {
        userId,
        status: CartStatus.ACTIVE,
      },
      include: {
        items: {
          include: {
            dish: {
              include: {
                restaurant: true,
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new CheckoutError("Your cart is empty.", 400);
    }

    const restaurantGroups = new Map<
      string,
      {
        restaurant: (typeof cart.items)[number]["dish"]["restaurant"];
        items: (typeof cart.items)[number][];
        subtotal: Prisma.Decimal;
        distanceKm: number;
        deliveryFee: Prisma.Decimal;
      }
    >();

    for (const item of cart.items) {
      const restaurant = item.dish.restaurant;

      if (!restaurant.isOpen) {
        throw new CheckoutError(
          `${restaurant.name} is currently closed.`,
          400,
        );
      }

      let group = restaurantGroups.get(restaurant.id);

      if (!group) {
        const distanceKm = calculateDistanceKm(
          restaurant.lat,
          restaurant.lng,
          input.deliveryLat,
          input.deliveryLng,
        );

        if (distanceKm > MAX_DELIVERY_DISTANCE_KM) {
          throw new CheckoutError(
            `${restaurant.name} is outside the 25 km delivery radius.`,
            400,
          );
        }

        group = {
          restaurant,
          items: [],
          subtotal: new Prisma.Decimal(0),
          distanceKm,
          deliveryFee: calculateDeliveryFee(distanceKm),
        };

        restaurantGroups.set(restaurant.id, group);
      }

      group.items.push(item);

      group.subtotal = group.subtotal.plus(
        new Prisma.Decimal(item.dish.price).mul(item.quantity),
      );
    }

    let subtotal = new Prisma.Decimal(0);
    let totalDeliveryFee = new Prisma.Decimal(0);

    for (const group of restaurantGroups.values()) {
      subtotal = subtotal.plus(group.subtotal);
      totalDeliveryFee = totalDeliveryFee.plus(group.deliveryFee);
    }

    const total = subtotal.plus(totalDeliveryFee);

    // Create one combined customer order.
    const order = await tx.order.create({
      data: {
        userId,
        status: OrderStatus.PLACED,
        subtotal,
        deliveryFee: totalDeliveryFee,
        total,
        deliveryAddress: address,
        deliveryLat: input.deliveryLat,
        deliveryLng: input.deliveryLng,
      },
    });

    // Create one independent fulfilment per restaurant.
    for (const group of restaurantGroups.values()) {
      const fulfillment = await tx.orderFulfillment.create({
        data: {
          orderId: order.id,
          restaurantId: group.restaurant.id,
          restaurantName: group.restaurant.name,
          status: FulfillmentStatus.PLACED,
          distanceKm: Number(group.distanceKm.toFixed(2)),
          deliveryFee: group.deliveryFee,
          subtotal: group.subtotal,
        },
      });

      // Save order-time dish name and price snapshots.
      await tx.orderItem.createMany({
        data: group.items.map((item) => ({
          orderId: order.id,
          dishId: item.dishId,
          fulfillmentId: fulfillment.id,
          dishName: item.dish.name,
          quantity: item.quantity,
          unitPrice: new Prisma.Decimal(item.dish.price),
        })),
      });
    }

    // Record one combined COD payment.
    await tx.payment.create({
      data: {
        orderId: order.id,
        method: PaymentMethod.COD,
        status: PaymentStatus.PENDING,
        amount: total,
        currency: "INR",
      },
    });

    // Mark the cart checked out after successful creation.
    await tx.cart.update({
      where: { id: cart.id },
      data: { status: CartStatus.CHECKED_OUT },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        items: true,
        fulfillments: {
          include: {
            items: true,
          },
        },
        payment: true,
      },
    });
  });
}

// ======================================================
// READ-ONLY CHECKOUT QUOTE
// Does not create an order, payment, or modify the cart.
// ======================================================

export async function getCheckoutQuote(
  userId: string,
  input: CheckoutInput,
) {
  const address = input.deliveryAddress.trim();

  if (!address || address.length < 5 || address.length > 500) {
    throw new CheckoutError("Please provide a valid delivery address.");
  }

  if (
    !Number.isFinite(input.deliveryLat) ||
    input.deliveryLat < -90 ||
    input.deliveryLat > 90 ||
    !Number.isFinite(input.deliveryLng) ||
    input.deliveryLng < -180 ||
    input.deliveryLng > 180
  ) {
    throw new CheckoutError("Please provide valid delivery coordinates.");
  }

  const cart = await prisma.cart.findFirst({
    where: {
      userId,
      status: CartStatus.ACTIVE,
    },
    include: {
      items: {
        include: {
          dish: {
            include: {
              restaurant: true,
            },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    throw new CheckoutError("Your cart is empty.", 400);
  }

  type CartItem = (typeof cart.items)[number];

  const restaurantGroups = new Map<
    string,
    {
      restaurant: CartItem["dish"]["restaurant"];
      items: CartItem[];
      subtotal: Prisma.Decimal;
      distanceKm: number;
      deliveryFee: Prisma.Decimal;
    }
  >();

  for (const item of cart.items) {
    const restaurant = item.dish.restaurant;

    if (!restaurant.isOpen) {
      throw new CheckoutError(
        `${restaurant.name} is currently closed.`,
        400,
      );
    }

    let group = restaurantGroups.get(restaurant.id);

    if (!group) {
      const distanceKm = calculateDistanceKm(
        restaurant.lat,
        restaurant.lng,
        input.deliveryLat,
        input.deliveryLng,
      );

      if (distanceKm > MAX_DELIVERY_DISTANCE_KM) {
        throw new CheckoutError(
          `${restaurant.name} is outside the 25 km delivery radius.`,
          400,
        );
      }

      group = {
        restaurant,
        items: [],
        subtotal: new Prisma.Decimal(0),
        distanceKm,
        deliveryFee: calculateDeliveryFee(distanceKm),
      };

      restaurantGroups.set(restaurant.id, group);
    }

    group.items.push(item);

    group.subtotal = group.subtotal.plus(
      new Prisma.Decimal(item.dish.price).mul(item.quantity),
    );
  }

  let subtotal = new Prisma.Decimal(0);
  let deliveryFee = new Prisma.Decimal(0);

  for (const group of restaurantGroups.values()) {
    subtotal = subtotal.plus(group.subtotal);
    deliveryFee = deliveryFee.plus(group.deliveryFee);
  }

  return {
    subtotal: subtotal.toFixed(2),
    deliveryFee: deliveryFee.toFixed(2),
    total: subtotal.plus(deliveryFee).toFixed(2),
    currency: "INR",
    restaurants: Array.from(restaurantGroups.values()).map((group) => ({
      restaurantId: group.restaurant.id,
      restaurantName: group.restaurant.name,
      distanceKm: Number(group.distanceKm.toFixed(2)),
      subtotal: group.subtotal.toFixed(2),
      deliveryFee: group.deliveryFee.toFixed(2),
      items: group.items.map((item) => ({
        dishId: item.dishId,
        dishName: item.dish.name,
        quantity: item.quantity,
        unitPrice: new Prisma.Decimal(item.dish.price).toFixed(2),
      })),
    })),
  };
}

// ======================================================
// USER ORDER HISTORY
// Read-only, paginated, and restricted to the given user.
// ======================================================

export async function getUserOrders(
  userId: string,
  page = 1,
  limit = 10,
) {
  if (!Number.isInteger(page) || page < 1) {
    throw new CheckoutError("Invalid page number.", 400);
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new CheckoutError("Invalid page size.", 400);
  }

  const skip = (page - 1) * limit;

  const [orders, totalOrders] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        items: true,
        fulfillments: {
          include: {
            items: true,
          },
        },
        payment: true,
      },
    }),
    prisma.order.count({
      where: { userId },
    }),
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      totalOrders,
      totalPages: Math.ceil(totalOrders / limit),
    },
  };
}

// ======================================================
// SINGLE ORDER TRACKING DETAILS
// Read-only and restricted to the owning customer.
// ======================================================

export async function getUserOrderById(
  userId: string,
  orderId: string,
) {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      userId,
    },
    include: {
      items: true,
      fulfillments: {
        include: {
          items: true,
        },
      },
      payment: true,
    },
  });

  if (!order) {
    throw new CheckoutError("Order not found.", 404);
  }

  return order;
}

// ======================================================
// DEMO ORDER STATUS SIMULATOR
// Advances only the authenticated owner's COD order.
// This is for demonstration; it is not a restaurant update.
// ======================================================

export async function advanceDemoOrderStatus(
  userId: string,
  orderId: string,
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: { fulfillments: true, payment: true },
    });

    if (!order) {
      throw new CheckoutError("Order not found.", 404);
    }
    if (order.payment?.method !== PaymentMethod.COD) {
      throw new CheckoutError("Demo tracking is available only for COD orders.", 400);
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new CheckoutError("A cancelled order cannot be advanced.", 400);
    }
    if (order.status === OrderStatus.DELIVERED) {
      throw new CheckoutError("This order is already delivered.", 400);
    }
    if (order.fulfillments.length === 0) {
      throw new CheckoutError("This order has no restaurant fulfilments.", 400);
    }

    const fulfillmentSteps: FulfillmentStatus[] = [
      FulfillmentStatus.PLACED,
      FulfillmentStatus.ACCEPTED,
      FulfillmentStatus.PREPARING,
      FulfillmentStatus.READY_FOR_PICKUP,
      FulfillmentStatus.OUT_FOR_DELIVERY,
      FulfillmentStatus.DELIVERED,
    ];
    const nextStatus = (current: FulfillmentStatus) => {
      const index = fulfillmentSteps.indexOf(current);
      return index >= 0 && index < fulfillmentSteps.length - 1
        ? fulfillmentSteps[index + 1]
        : current;
    };

    for (const fulfillment of order.fulfillments) {
      await tx.orderFulfillment.update({
        where: { id: fulfillment.id },
        data: { status: nextStatus(fulfillment.status) },
      });
    }

    const nextFulfillmentStatus = nextStatus(order.fulfillments[0].status);
    const orderStatusByFulfillment: Record<FulfillmentStatus, OrderStatus> = {
      PLACED: OrderStatus.PLACED,
      ACCEPTED: OrderStatus.ACCEPTED,
      PREPARING: OrderStatus.PREPARING,
      READY_FOR_PICKUP: OrderStatus.PREPARING,
      OUT_FOR_DELIVERY: OrderStatus.OUT_FOR_DELIVERY,
      DELIVERED: OrderStatus.DELIVERED,
      CANCELLED: OrderStatus.CANCELLED,
    };

    await tx.order.update({
      where: { id: order.id },
      data: { status: orderStatusByFulfillment[nextFulfillmentStatus] },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        items: true,
        fulfillments: { include: { items: true } },
        payment: true,
      },
    });
  });
}


// ======================================================
// RAZORPAY TEST/LIVE PAYMENT FLOW
// Create a pending order first; only mark it placed after
// verifying the provider signature and captured payment.
// ======================================================

type RazorpayCheckoutInput = CheckoutInput;

function razorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new CheckoutError("Online payments are not configured on the server.", 503);
  }
  return { keyId, keySecret };
}

async async function razorpayRequest(path: string, init: RequestInit = {}) {
  const { keyId, keySecret } = razorpayCredentials();
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  const responseText = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = responseText ? JSON.parse(responseText) as Record<string, unknown> : {};
  } catch {
    body = {};
  }

  if (!response.ok) {
    const providerError =
      body.error && typeof body.error === "object"
        ? body.error as Record<string, unknown>
        : {};
    const description =
      (typeof providerError.description === "string" && providerError.description) ||
      (typeof body.description === "string" && body.description) ||
      "Razorpay request failed.";
    const code =
      typeof providerError.code === "string" ? providerError.code : "UNKNOWN";
    console.error("Razorpay API request failed", {
      status: response.status,
      code,
      description,
    });
    throw new CheckoutError(`Razorpay error (${response.status}): ${description}`, 502);
  }

  return body;
}

export async function createRazorpayPaymentOrder(userId: string, input: RazorpayCheckoutInput) {
  const quote = await getCheckoutQuote(userId, input);
  const amount = Math.round(Number(quote.total) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new CheckoutError("Invalid payment amount.");
  }

  const cart = await prisma.cart.findFirst({
    where: { userId, status: CartStatus.ACTIVE },
    include: { items: { include: { dish: { include: { restaurant: true } } } } },
  });
  if (!cart || cart.items.length === 0) throw new CheckoutError("Your cart is empty.");

  const pending = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        userId,
        status: OrderStatus.PENDING_PAYMENT,
        subtotal: new Prisma.Decimal(quote.subtotal),
        deliveryFee: new Prisma.Decimal(quote.deliveryFee),
        total: new Prisma.Decimal(quote.total),
        deliveryAddress: input.deliveryAddress.trim(),
        deliveryLat: input.deliveryLat,
        deliveryLng: input.deliveryLng,
      },
    });
    await tx.payment.create({
      data: {
        orderId: order.id,
        method: PaymentMethod.RAZORPAY,
        status: PaymentStatus.PENDING,
        amount: new Prisma.Decimal(quote.total),
        currency: "INR",
      },
    });
    return order;
  });

  try {
    const providerOrder = await razorpayRequest("orders", {
      method: "POST",
      body: JSON.stringify({
        amount,
        currency: "INR",
        receipt: pending.id.slice(0, 40),
        notes: { app: "Twiggy Genie", userId, orderId: pending.id },
      }),
    });
    const providerOrderId = providerOrder.id;
    if (typeof providerOrderId !== "string") throw new CheckoutError("Razorpay did not return an order ID.", 502);
    await prisma.payment.update({
      where: { orderId: pending.id },
      data: { providerOrderId },
    });
    return {
      orderId: pending.id,
      razorpayOrderId: providerOrderId,
      amount,
      currency: "INR",
      keyId: razorpayCredentials().keyId,
      name: "Twiggy Genie",
      description: "Food order payment",
    };
  } catch (error) {
    await prisma.order.delete({ where: { id: pending.id } }).catch(() => undefined);
    throw error;
  }
}

export async function verifyRazorpayPayment(
  userId: string,
  input: { orderId: string; razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
) {
  const order = await prisma.order.findFirst({
    where: { id: input.orderId, userId },
    include: { payment: true },
  });
  if (!order || !order.payment) throw new CheckoutError("Pending payment order not found.", 404);
  if (order.status !== OrderStatus.PENDING_PAYMENT ||
      order.payment.method !== PaymentMethod.RAZORPAY ||
      order.payment.providerOrderId !== input.razorpayOrderId) {
    throw new CheckoutError("This payment does not match the pending order.", 400);
  }

  const { keySecret } = razorpayCredentials();
  const expected = createHmac("sha256", keySecret)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest("hex");
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(input.razorpaySignature);
  if (expectedBuffer.length !== receivedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)) {
    throw new CheckoutError("Payment signature verification failed.", 400);
  }

  const providerPayment = await razorpayRequest(`payments/${encodeURIComponent(input.razorpayPaymentId)}`);
  if (providerPayment.order_id !== input.razorpayOrderId ||
      providerPayment.currency !== "INR" ||
      Number(providerPayment.amount) !== Math.round(Number(order.total) * 100) ||
      providerPayment.status !== "captured") {
    throw new CheckoutError("Payment has not been captured for this order.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findFirst({
      where: { id: input.orderId, userId },
      include: { payment: true },
    });
    if (!current || current.status !== OrderStatus.PENDING_PAYMENT ||
        current.payment?.providerOrderId !== input.razorpayOrderId) {
      throw new CheckoutError("This order is no longer awaiting payment.", 409);
    }
    const cart = await tx.cart.findFirst({
      where: { userId, status: CartStatus.ACTIVE },
      include: { items: { include: { dish: { include: { restaurant: true } } } } },
    });
    if (!cart || cart.items.length === 0) throw new CheckoutError("Your cart is empty.", 409);

    const groups = new Map<string, { restaurant: (typeof cart.items)[number]["dish"]["restaurant"]; items: typeof cart.items; subtotal: Prisma.Decimal; distanceKm: number; deliveryFee: Prisma.Decimal }>();
    for (const item of cart.items) {
      const restaurant = item.dish.restaurant;
      let group = groups.get(restaurant.id);
      if (!group) {
        const distanceKm = calculateDistanceKm(restaurant.lat, restaurant.lng, current.deliveryLat!, current.deliveryLng!);
        if (!restaurant.isOpen || distanceKm > MAX_DELIVERY_DISTANCE_KM) {
          throw new CheckoutError(`${restaurant.name} is unavailable for this delivery location.`, 409);
        }
        group = { restaurant, items: [], subtotal: new Prisma.Decimal(0), distanceKm, deliveryFee: calculateDeliveryFee(distanceKm) };
        groups.set(restaurant.id, group);
      }
      group.items.push(item);
      group.subtotal = group.subtotal.plus(new Prisma.Decimal(item.dish.price).mul(item.quantity));
    }

    for (const group of groups.values()) {
      const fulfillment = await tx.orderFulfillment.create({
        data: {
          orderId: current.id,
          restaurantId: group.restaurant.id,
          restaurantName: group.restaurant.name,
          status: FulfillmentStatus.PLACED,
          distanceKm: Number(group.distanceKm.toFixed(2)),
          deliveryFee: group.deliveryFee,
          subtotal: group.subtotal,
        },
      });
      await tx.orderItem.createMany({
        data: group.items.map((item) => ({
          orderId: current.id,
          dishId: item.dishId,
          fulfillmentId: fulfillment.id,
          dishName: item.dish.name,
          quantity: item.quantity,
          unitPrice: new Prisma.Decimal(item.dish.price),
        })),
      });
    }

    await tx.payment.update({
      where: { orderId: current.id },
      data: { status: PaymentStatus.PAID, providerPaymentId: input.razorpayPaymentId, paidAt: new Date() },
    });
    await tx.order.update({ where: { id: current.id }, data: { status: OrderStatus.PLACED } });
    await tx.cart.update({ where: { id: cart.id }, data: { status: CartStatus.CHECKED_OUT } });

    return tx.order.findUniqueOrThrow({
      where: { id: current.id },
      include: { items: true, fulfillments: { include: { items: true } }, payment: true },
    });
  });
}
