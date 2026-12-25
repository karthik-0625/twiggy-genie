import { CartStatus, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export class CartError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "CartError";
    this.statusCode = statusCode;
  }
}

const cartInclude = {
  items: {
    include: {
      dish: {
        include: {
          restaurant: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
};

async function getOrCreateActiveCart(userId: string) {
  let cart = await prisma.cart.findFirst({
    where: {
      userId,
      status: CartStatus.ACTIVE,
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: {
        userId,
        status: CartStatus.ACTIVE,
      },
    });
  }

  return cart;
}

function formatCart(cart: any) {
  const items = cart.items.map((item: any) => {
    const unitPrice = new Prisma.Decimal(item.dish.price);
    const lineTotal = unitPrice.mul(item.quantity);

    return {
      itemId: item.id,
      dishId: item.dishId,
      dishName: item.dish.name,
      restaurantId: item.dish.restaurantId,
      restaurantName: item.dish.restaurant.name,
      quantity: item.quantity,
      unitPrice: unitPrice.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    };
  });

  const subtotal = items.reduce(
    (sum: Prisma.Decimal, item: any) => sum.plus(item.lineTotal),
    new Prisma.Decimal(0)
  );

  return {
    cartId: cart.id,
    userId: cart.userId,
    status: cart.status,
    items,
    itemCount: items.reduce((sum: number, item: any) => sum + item.quantity, 0),
    subtotal: subtotal.toFixed(2),
    total: subtotal.toFixed(2),
    currency: "INR",
    updatedAt: cart.updatedAt,
  };
}

export async function getCart(userId: string) {
  const cart = await getOrCreateActiveCart(userId);
  const completeCart = await prisma.cart.findUnique({
    where: { id: cart.id },
    include: cartInclude,
  });

  if (!completeCart) {
    throw new CartError("Cart not found", 404);
  }

  return formatCart(completeCart);
}

export async function addItem(userId: string, dishId: string, quantity = 1) {
  if (!dishId || typeof dishId !== "string") {
    throw new CartError("Valid dishId is required");
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new CartError("Quantity must be between 1 and 99");
  }

  const dish = await prisma.dish.findUnique({ where: { id: dishId } });
  if (!dish) {
    throw new CartError("Dish not found", 404);
  }

  const cart = await getOrCreateActiveCart(userId);

  await prisma.cartItem.upsert({
    where: {
      cartId_dishId: {
        cartId: cart.id,
        dishId,
      },
    },
    create: {
      cartId: cart.id,
      dishId,
      quantity,
    },
    update: {
      quantity: {
        increment: quantity,
      },
    },
  });

  return getCart(userId);
}

export async function updateItemQuantity(
  userId: string,
  itemId: string,
  quantity: number
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new CartError("Quantity must be between 1 and 99");
  }

  const cart = await prisma.cart.findFirst({
    where: { userId, status: CartStatus.ACTIVE },
    select: { id: true },
  });
  if (!cart) {
    throw new CartError("Active cart not found", 404);
  }

  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cartId: cart.id },
  });
  if (!item) {
    throw new CartError("Cart item not found", 404);
  }

  await prisma.cartItem.update({
    where: { id: itemId },
    data: { quantity },
  });

  return getCart(userId);
}

export async function removeItem(userId: string, itemId: string) {
  const cart = await prisma.cart.findFirst({
    where: { userId, status: CartStatus.ACTIVE },
    select: { id: true },
  });
  if (!cart) {
    throw new CartError("Active cart not found", 404);
  }

  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cartId: cart.id },
  });
  if (!item) {
    throw new CartError("Cart item not found", 404);
  }

  await prisma.cartItem.delete({ where: { id: itemId } });
  return getCart(userId);
}

export async function clearCart(userId: string) {
  const cart = await prisma.cart.findFirst({
    where: { userId, status: CartStatus.ACTIVE },
  });
  if (!cart) {
    throw new CartError("Active cart not found", 404);
  }

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  return getCart(userId);
}
