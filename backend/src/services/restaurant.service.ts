import { Prisma, VegType } from "@prisma/client";
import { prisma } from "./prisma";

export type RestaurantSearchParams = {
    q?: string;
    city?: string;
    cuisine?: string;
    isOpen?: boolean;
    priceBand?: number;
    minRating?: number;
    vegType?: VegType;
    jainFriendly?: boolean;
    maxSpiceLevel?: number;
    maxPrice?: number;
    sort?: "rating" | "price_asc" | "price_desc" | "newest";
    page?: number;
    limit?: number;
};

export async function searchRestaurants(params: RestaurantSearchParams = {}) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.RestaurantWhereInput = {};

    if (params.city) {
        where.city = { equals: params.city, mode: "insensitive" };
    }

    if (params.cuisine) {
        where.cuisine = { equals: params.cuisine, mode: "insensitive" };
    }

    if (typeof params.isOpen === "boolean") {
        where.isOpen = params.isOpen;
    }

    if (typeof params.priceBand === "number") {
        where.priceBand = params.priceBand;
    }

    if (typeof params.minRating === "number") {
        where.rating = { gte: params.minRating };
    }

    const dishFilters: Prisma.DishWhereInput = {};
    if (params.vegType) dishFilters.vegType = params.vegType;
    if (typeof params.jainFriendly === "boolean") {
        dishFilters.jainFriendly = params.jainFriendly;
    }
    if (typeof params.maxSpiceLevel === "number") {
        dishFilters.spiceLevel = { lte: params.maxSpiceLevel };
    }
    if (typeof params.maxPrice === "number") {
        dishFilters.price = { lte: params.maxPrice };
    }

    if (Object.keys(dishFilters).length > 0) {
        where.dishes = { some: dishFilters };
    }

    if (params.q && params.q.trim()) {
        const q = params.q.trim();
        where.OR = [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { cuisine: { contains: q, mode: "insensitive" } },
            { dishes: { some: { name: { contains: q, mode: "insensitive" } } } },
        ];
    }

    let orderBy: Prisma.RestaurantOrderByWithRelationInput;
    switch (params.sort) {
        case "price_asc":
            orderBy = { priceBand: "asc" };
            break;
        case "price_desc":
            orderBy = { priceBand: "desc" };
            break;
        case "newest":
            orderBy = { id: "desc" };
            break;
        case "rating":
        default:
            orderBy = { rating: "desc" };
            break;
    }

    const queryArgs = {
        where,
        orderBy,
        take: limit,
        skip,
        include: {
            _count: {
                select: { dishes: true },
            },
        },
    } satisfies Prisma.RestaurantFindManyArgs;

    const [restaurants, total] = await Promise.all([
        prisma.restaurant.findMany(queryArgs),
        prisma.restaurant.count({ where }),
    ]);

    return {
        data: restaurants,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}



export async function getRestaurantMenu(
    restaurantId: string,
    filters: {
        vegType?: VegType;
        jainFriendly?: boolean;
        maxSpiceLevel?: number;
        maxPrice?: number;
        q?: string;
        excludeAllergens?: string[];
        allergens?: string[] | string;
    } = {}
) {
    const where: Prisma.DishWhereInput = { restaurantId };

    if (filters.vegType) {
        where.vegType = filters.vegType;
    }

    if (typeof filters.jainFriendly === "boolean") {
        where.jainFriendly = filters.jainFriendly;
    }

    if (typeof filters.maxSpiceLevel === "number") {
        where.spiceLevel = { lte: filters.maxSpiceLevel };
    }

    if (typeof filters.maxPrice === "number") {
        where.price = { lte: filters.maxPrice };
    }

    const rawAllergens = filters.excludeAllergens ?? filters.allergens;
    const excluded = Array.isArray(rawAllergens)
        ? rawAllergens
        : typeof rawAllergens === "string"
            ? rawAllergens.split(",").map((s) => s.trim()).filter(Boolean)
            : [];

    if (excluded.length > 0) {
        const existingNot = Array.isArray(where.NOT)
            ? where.NOT
            : where.NOT
                ? [where.NOT]
                : [];
        where.NOT = [...existingNot, { allergens: { hasSome: excluded } }];
    }
    if (filters.q && filters.q.trim()) {
        where.name = { contains: filters.q.trim(), mode: "insensitive" };
    }

    return prisma.dish.findMany({
        where,
        orderBy: [{ rating: "desc" }, { price: "asc" }],
    });
}
