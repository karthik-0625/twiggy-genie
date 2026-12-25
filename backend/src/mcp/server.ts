
import { VegType } from "@prisma/client";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import type { NeonAuthPayload } from "../middleware/neon-auth.middleware";
import { getOrCreateNeonUser } from "../services/auth.service";
import {
  addItem,
  getCart,
  removeItem,
  updateItemQuantity,
} from "../services/cart.service";
import {
  getRestaurantMenu,
  searchRestaurants,
} from "../services/restaurant.service";
import { prisma } from "../services/prisma";

function toolResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function toolError(error: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: error instanceof Error ? error.message : "Tool execution failed.",
      },
    ],
    isError: true,
  };
}

const restaurantSearchSchema = z.object({
  q: z.string().optional(),
  city: z.string().optional(),
  cuisine: z.string().optional(),
  diet: z.enum(["veg", "jain", "egg", "nonveg"]).optional(),
  maxPrice: z.number().positive().optional(),
  maxSpiceLevel: z.number().int().min(0).max(5).optional(),
  isOpen: z.boolean().optional(),
  minRating: z.number().min(0).max(5).optional(),
  sort: z.enum(["rating", "price_asc", "price_desc", "newest"]).optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

function mapDietToVegType(diet?: "veg" | "jain" | "egg" | "nonveg") {
  switch (diet) {
    case "veg":
    case "jain":
      return VegType.VEG;
    case "egg":
      return VegType.EGG;
    case "nonveg":
      return VegType.NONVEG;
    default:
      return undefined;
  }
}

async function getVegetarianRestaurantStats(restaurantIds: string[]) {
  const restaurants = await prisma.restaurant.findMany({
    where: {
      id: { in: restaurantIds },
    },
    select: {
      id: true,
      dishes: {
        select: {
          vegType: true,
        },
      },
    },
  });

  return restaurants.map((restaurant) => {
    const totalDishes = restaurant.dishes.length;

    const vegDishes = restaurant.dishes.filter(
      (dish) => dish.vegType === VegType.VEG
    ).length;

    return {
      id: restaurant.id,
      totalDishes,
      vegDishes,
      vegPercentage:
        totalDishes > 0
          ? Math.round((vegDishes / totalDishes) * 100)
          : 0,
    };
  });
}

export async function createTwiggyMcpServer(identity: NeonAuthPayload) {
  const user = await getOrCreateNeonUser(identity);

  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0",
  });

  // 1. Search restaurants
  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search real Twiggy restaurants by city, cuisine, name, dietary preference, price, spice level, rating and availability. For vegetarian searches, only return restaurants with at least 70% vegetarian dishes.",
      inputSchema: {
        q: z.string().optional(),
        city: z.string().optional(),
        cuisine: z.string().optional(),
        diet: z.enum(["veg", "jain", "egg", "nonveg"]).optional(),
        maxPrice: z.number().positive().optional(),
        maxSpiceLevel: z.number().int().min(0).max(5).optional(),
        isOpen: z.boolean().optional(),
        minRating: z.number().min(0).max(5).optional(),
        sort: z.enum(["rating", "price_asc", "price_desc", "newest"]).optional(),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async (args) => {
      try {
        const parsed = restaurantSearchSchema.safeParse(args);

        if (!parsed.success) {
          return toolError(new Error("Invalid restaurant search filters."));
        }

        const {
          diet,
          limit = 10,
          page = 1,
          ...filters
        } = parsed.data;

        const result = await searchRestaurants({
          ...filters,
          limit: diet === "veg" ? Math.min(50, Math.max(limit, 20)) : limit,
          page,
          vegType: mapDietToVegType(diet),
          jainFriendly: diet === "jain" ? true : undefined,
        });

        let restaurants = result.data.map((restaurant) => ({
          id: restaurant.id,
          name: restaurant.name,
          city: restaurant.city,
          cuisine: restaurant.cuisine,
          rating: restaurant.rating,
          isOpen: restaurant.isOpen,
          dishCount: restaurant._count?.dishes ?? 0,
        }));

        let total = result.pagination.total;

        if (diet === "veg") {
          const stats = await getVegetarianRestaurantStats(
            restaurants.map((restaurant) => restaurant.id)
          );

          const statsById = new Map(stats.map((stat) => [stat.id, stat]));

          restaurants = restaurants
            .map((restaurant) => {
              const stat = statsById.get(restaurant.id);

              return {
                ...restaurant,
                vegDishes: stat?.vegDishes ?? 0,
                totalDishes: stat?.totalDishes ?? 0,
                vegPercentage: stat?.vegPercentage ?? 0,
              };
            })
            .filter((restaurant) => restaurant.vegPercentage >= 70)
            .sort(
              (a, b) =>
                b.rating - a.rating ||
                b.vegPercentage - a.vegPercentage ||
                b.vegDishes - a.vegDishes
            )
            .slice(0, limit);

          total = restaurants.length;
        }

        return toolResult({
          success: true,
          total,
          restaurants,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 2. Get restaurant menu
  server.registerTool(
    "get_restaurant_menu",
    {
      description:
        "Retrieve real dishes from a restaurant using its exact restaurant ID. Supports dietary, price, spice, allergen and text filters.",
      inputSchema: {
        restaurantId: z.string().min(1),
        q: z.string().optional(),
        diet: z.enum(["veg", "jain", "egg", "nonveg"]).optional(),
        maxPrice: z.number().positive().optional(),
        maxSpiceLevel: z.number().int().min(0).max(5).optional(),
        excludeAllergens: z.array(z.string()).optional(),
      },
    },
    async (args) => {
      try {
        const filters: {
          vegType?: VegType;
          jainFriendly?: boolean;
          maxPrice?: number;
          maxSpiceLevel?: number;
          q?: string;
          excludeAllergens?: string[];
        } = {
          q: args.q,
          maxPrice: args.maxPrice,
          maxSpiceLevel: args.maxSpiceLevel,
          excludeAllergens: args.excludeAllergens,
        };

        switch (args.diet) {
          case "veg":
            filters.vegType = VegType.VEG;
            break;
          case "jain":
            filters.vegType = VegType.VEG;
            filters.jainFriendly = true;
            break;
          case "egg":
            filters.vegType = VegType.EGG;
            break;
          case "nonveg":
            filters.vegType = VegType.NONVEG;
            break;
        }

        const dishes = await getRestaurantMenu(args.restaurantId, filters);

        return toolResult({
          success: true,
          restaurantId: args.restaurantId,
          total: dishes.length,
          dishes: dishes.map((dish) => ({
            id: dish.id,
            name: dish.name,
            price: dish.price.toString(),
            vegType: dish.vegType,
            rating: dish.rating,
          })),
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 3. Read authenticated user's cart
  server.registerTool(
    "get_cart",
    {
      description:
        "Read the current authenticated user's active cart. Never access another user's cart.",
      inputSchema: {},
    },
    async () => {
      try {
        return toolResult(await getCart(user.id));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 4. Prepare a verified cart addition proposal. No cart mutation.
  server.registerTool(
    "prepare_cart_addition",
    {
      description:
        "Verify a dish and prepare a cart addition proposal. This tool never modifies the cart. The user must confirm through the frontend.",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
      },
    },
    async (args) => {
      try {
        const dish = await prisma.dish.findUnique({
          where: { id: args.dishId },
          include: {
            restaurant: true,
          },
        });

        if (!dish) {
          return toolError(new Error("The requested dish was not found."));
        }

        return toolResult({
          success: true,
          proposal: {
            dishId: dish.id,
            dishName: dish.name,
            restaurantName: dish.restaurant.name,
            quantity: args.quantity,
            unitPrice: dish.price.toString(),
          },
          requiresConfirmation: true,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 5. Direct cart mutation tool (not exposed to Groq)
  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the authenticated user's cart after explicit confirmation.",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
        userConfirmed: z.literal(true),
      },
    },
    async (args) => {
      try {
        const cart = await addItem(user.id, args.dishId, args.quantity);
        return toolResult({
          success: true,
          message: "Item added to the cart.",
          cart,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 6. Direct cart mutation tool (not exposed to Groq)
  server.registerTool(
    "update_cart_item",
    {
      description:
        "Update an authenticated cart item's quantity after explicit confirmation.",
      inputSchema: {
        itemId: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
        userConfirmed: z.literal(true),
      },
    },
    async (args) => {
      try {
        const cart = await updateItemQuantity(
          user.id,
          args.itemId,
          args.quantity
        );

        return toolResult({
          success: true,
          message: "Cart item quantity updated.",
          cart,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  // 7. Direct cart mutation tool (not exposed to Groq)
  server.registerTool(
    "remove_cart_item",
    {
      description:
        "Remove an item from the authenticated user's cart after explicit confirmation.",
      inputSchema: {
        itemId: z.string().min(1),
        userConfirmed: z.literal(true),
      },
    },
    async (args) => {
      try {
        const cart = await removeItem(user.id, args.itemId);
        return toolResult({
          success: true,
          message: "Item removed from the cart.",
          cart,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  return server;
}
