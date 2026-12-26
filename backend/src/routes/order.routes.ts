
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";

import { requireNeonAuth } from "../middleware/neon-auth.middleware";
import { getOrCreateNeonUser } from "../services/auth.service";
import {
  CheckoutError,
  advanceDemoOrderStatus,
  createCodOrder,
  getCheckoutQuote,
  createRazorpayPaymentOrder,
  verifyRazorpayPayment,
  getUserOrderById,
  getUserOrders,
} from "../services/order.service";

const router = Router();

router.use(requireNeonAuth);

const checkoutSchema = z.object({
  deliveryAddress: z.string().trim().min(5).max(500),
  deliveryLat: z.number().finite().min(-90).max(90),
  deliveryLng: z.number().finite().min(-180).max(180),
});
const orderHistorySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

async function getUserId(req: Request): Promise<string> {
  if (!req.neonAuth) {
    throw new Error("Authenticated identity is missing.");
  }

  const user = await getOrCreateNeonUser(req.neonAuth);
  return user.id;
}

function handleRouteError(
  error: unknown,
  res: Response,
  next: NextFunction
): void {
  if (error instanceof CheckoutError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  if (
    error instanceof Error &&
    error.message ===
      "An account with this email already exists. Account linking requires verification."
  ) {
    res.status(409).json({
      success: false,
      message: error.message,
    });
    return;
  }

  next(error);
}

// POST /api/orders/:orderId/demo/advance
router.post("/:orderId/demo/advance", async (req, res, next) => {
  try {
    const parsedOrderId = z.string().trim().min(1).safeParse(req.params.orderId);
    if (!parsedOrderId.success) {
      res.status(400).json({ success: false, message: "Invalid order ID." });
      return;
    }

    const userId = await getUserId(req);
    const order = await advanceDemoOrderStatus(userId, parsedOrderId.data);
    res.status(200).json({
      success: true,
      message: "Demo order status advanced.",
      data: order,
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

// GET /api/orders/:orderId
router.get("/:orderId", async (req, res, next) => {
  try {
    const orderId = z.string().trim().min(1).safeParse(req.params.orderId);

    if (!orderId.success) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
      return;
    }

    const userId = await getUserId(req);
    const order = await getUserOrderById(userId, orderId.data);

    res.status(200).json({
      success: true,
      message: "Order tracking details retrieved successfully.",
      data: order,
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

// GET /api/orders
router.get("/", async (req, res, next) => {
  try {
    const parsed = orderHistorySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid order history pagination.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const userId = await getUserId(req);

    const result = await getUserOrders(
      userId,
      parsed.data.page,
      parsed.data.limit
    );

    res.status(200).json({
      success: true,
      message: "Order history retrieved successfully.",
      data: result.orders,
      pagination: result.pagination,
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});
// POST /api/orders/cod
router.post("/cod", async (req, res, next) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid checkout details.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const userId = await getUserId(req);

    const order = await createCodOrder(userId, parsed.data);

    res.status(201).json({
      success: true,
      message: "Cash on Delivery order placed successfully.",
      data: order,
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});


// POST /api/orders/razorpay/create
router.post("/razorpay/create", async (req, res, next) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid checkout details.", errors: parsed.error.flatten() });
      return;
    }
    const userId = await getUserId(req);
    const paymentOrder = await createRazorpayPaymentOrder(userId, parsed.data);
    res.status(201).json({ success: true, message: "Razorpay payment order created.", data: paymentOrder });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

// POST /api/orders/razorpay/verify
router.post("/razorpay/verify", async (req, res, next) => {
  try {
    const parsed = z.object({
      orderId: z.string().trim().min(1),
      razorpayOrderId: z.string().trim().min(1),
      razorpayPaymentId: z.string().trim().min(1),
      razorpaySignature: z.string().trim().min(1),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid payment verification details.", errors: parsed.error.flatten() });
      return;
    }
    const userId = await getUserId(req);
    const order = await verifyRazorpayPayment(userId, parsed.data);
    res.status(200).json({ success: true, message: "Payment verified and order placed successfully.", data: order });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

// POST /api/orders/quote
router.post("/quote", async (req, res, next) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid checkout details.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const userId = await getUserId(req);

    const quote = await getCheckoutQuote(userId, parsed.data);

    res.status(200).json({
      success: true,
      message: "Checkout quote calculated successfully.",
      data: quote,
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

export default router;
