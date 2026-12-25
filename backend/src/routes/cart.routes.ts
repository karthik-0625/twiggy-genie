
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireNeonAuth } from "../middleware/neon-auth.middleware";
import { getOrCreateNeonUser } from "../services/auth.service";
import {
  addItem,
  CartError,
  clearCart,
  getCart,
  removeItem,
  updateItemQuantity,
} from "../services/cart.service";
import {
  CheckoutError,
  createCodOrder,
  getCheckoutQuote,
  getUserOrders,
} from "../services/order.service";

const router = Router();

const itemIdParamSchema = z.object({
  itemId: z.string().trim().min(1, "itemId is required"),
});

const addItemSchema = z.object({
  dishId: z.string().trim().min(1, "dishId is required"),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
});

const updateItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(99),
});

// Every cart endpoint requires a valid Neon Auth JWT.
router.use(requireNeonAuth);

async function getUserId(req: Request): Promise<string> {
  if (!req.neonAuth) {
    throw new Error("Authenticated identity is missing.");
  }

  const user = await getOrCreateNeonUser(req.neonAuth);
  return user.id;
}

function parseItemId(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = itemIdParamSchema.safeParse({ itemId: value });
  return parsed.success ? parsed.data.itemId : null;
}

function handleRouteError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof CartError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  if (
    error instanceof Error &&
    error.message === "An account with this email already exists. Account linking requires verification."
  ) {
    res.status(409).json({
      success: false,
      message: error.message,
    });
    return;
  }

  next(error);
}

router.get("/", async (req, res, next) => {
  try {
    const userId = await getUserId(req);
    const cart = await getCart(userId);
    res.json({ success: true, data: cart });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

router.post("/items", async (req, res, next) => {
  try {
    const parsed = addItemSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid cart item payload",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const userId = await getUserId(req);
    const cart = await addItem(
      userId,
      parsed.data.dishId,
      parsed.data.quantity
    );

    res.status(201).json({ success: true, data: cart });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

router.patch("/items/:itemId", async (req, res, next) => {
  try {
    const itemId = parseItemId(req.params.itemId);

    if (!itemId) {
      res.status(400).json({ success: false, message: "Invalid itemId" });
      return;
    }

    const parsed = updateItemSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid cart update payload",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const userId = await getUserId(req);
    const cart = await updateItemQuantity(
      userId,
      itemId,
      parsed.data.quantity
    );

    res.json({ success: true, data: cart });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

router.delete("/items/:itemId", async (req, res, next) => {
  try {
    const itemId = parseItemId(req.params.itemId);

    if (!itemId) {
      res.status(400).json({ success: false, message: "Invalid itemId" });
      return;
    }

    const userId = await getUserId(req);
    const cart = await removeItem(userId, itemId);

    res.json({ success: true, data: cart });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

router.delete("/", async (req, res, next) => {
  try {
    const userId = await getUserId(req);
    const cart = await clearCart(userId);

    res.json({ success: true, data: cart });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

export default router;
