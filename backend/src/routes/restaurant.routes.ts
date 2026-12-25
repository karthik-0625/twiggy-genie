import { VegType } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  getRestaurantMenu,
  searchRestaurants,
} from "../services/restaurant.service";

const router = Router();

const searchSchema = z.object({
  city: z.string().trim().min(1).optional(),
  cuisine: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
  isOpen: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const menuSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.string().optional(),
  q: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

function mapDietToMenuFilters(diet?: "veg" | "jain" | "eggetarian" | "nonveg") {
  switch (diet) {
    case "jain":
      return { vegType: VegType.VEG, jainFriendly: true };
    case "veg":
      return { vegType: VegType.VEG };
    case "eggetarian":
      return { vegType: VegType.EGG };
    case "nonveg":
      return { vegType: VegType.NONVEG };
    default:
      return {};
  }
}

// GET /api/restaurants
router.get("/", async (req, res, next) => {
  try {
    const parsed = searchSchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant search parameters",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const query = parsed.data;
    const q = query.q ?? query.search;

    const result = await searchRestaurants({
      city: query.city,
      cuisine: query.cuisine,
      q,
      page: query.page,
      limit: query.limit,
      isOpen:
        query.isOpen === undefined ? undefined : query.isOpen === "true",
    });

    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

// GET /api/restaurants/:id/menu
router.get("/:id/menu", async (req, res, next) => {
  try {
    const id = req.params.id;

    const parsed = menuSchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid menu search parameters",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const query = parsed.data;
    const dietFilters = mapDietToMenuFilters(query.diet);
    const allergens = query.allergens
      ? query.allergens
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    const dishes = await getRestaurantMenu(id, {
      ...dietFilters,
      q: query.q ?? query.search,
      allergens,
    });

    if (!dishes) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
      return;
    }

    const start = (query.page - 1) * query.limit;
    const pagedDishes = dishes.slice(start, start + query.limit);

    res.json({
      success: true,
      data: pagedDishes,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: dishes.length,
        totalPages: Math.ceil(dishes.length / query.limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;