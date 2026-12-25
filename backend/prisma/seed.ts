
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient, VegType } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing from backend/.env");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

type Row = Record<string, any>;

function readJson(filename: string): Row[] {
  const filePath = path.resolve(process.cwd(), "..", "data", filename);
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));

  if (Array.isArray(parsed)) return parsed;

  for (const key of ["restaurants", "dishes", "data", "records"]) {
    if (Array.isArray(parsed[key])) return parsed[key];
  }

  throw new Error(`Could not find an array in ${filename}`);
}

function value(row: Row, ...keys: string[]): any {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) {
      return row[key];
    }
  }
  return undefined;
}

function numberValue(input: any, field: string): number {
  const result = Number(input);
  if (!Number.isFinite(result)) {
    throw new Error(`Invalid numeric value for ${field}: ${input}`);
  }
  return result;
}

function booleanValue(input: any): boolean {
  return input === true || input === 1 || String(input).toLowerCase() === "true";
}

function stringArray(input: any): string[] {
  if (Array.isArray(input)) {
    return input.map(String).map((item) => item.trim()).filter(Boolean);
  }

  if (typeof input === "string" && input.trim()) {
    return input.split(";").map((item) => item.trim()).filter(Boolean);
  }

  return [];
}

function requiredString(input: any, field: string): string {
  if (input === undefined || input === null || String(input).trim() === "") {
    throw new Error(`Missing required field: ${field}`);
  }
  return String(input).trim();
}

async function main() {
  const restaurants = readJson("restaurants.json");
  const dishes = readJson("dishes.json");

  console.log(`Found ${restaurants.length} restaurants.`);
  console.log(`Found ${dishes.length} dishes.`);

  const restaurantData = restaurants.map((row) => ({
    id: requiredString(value(row, "id"), "restaurant.id"),
    name: requiredString(value(row, "name"), "restaurant.name"),
    city: requiredString(value(row, "city"), "restaurant.city"),
    cuisine: requiredString(value(row, "cuisine"), "restaurant.cuisine"),
    description: String(value(row, "description") ?? ""),
    lat: numberValue(value(row, "lat"), "restaurant.lat"),
    lng: numberValue(value(row, "lng"), "restaurant.lng"),
    rating: numberValue(value(row, "rating"), "restaurant.rating"),
    openHours: String(value(row, "open_hours", "openHours") ?? ""),
    isOpen: booleanValue(value(row, "is_open", "isOpen")),
    priceBand: numberValue(value(row, "price_band", "priceBand"), "restaurant.priceBand"),
  }));

  const dishData = dishes.map((row) => {
    const rawType = requiredString(
      value(row, "veg_type", "vegType"),
      "dish.veg_type"
    ).toUpperCase();

    if (!["VEG", "EGG", "NONVEG"].includes(rawType)) {
      throw new Error(`Invalid veg_type: ${rawType}`);
    }

    return {
      id: requiredString(value(row, "id"), "dish.id"),
      restaurantId: requiredString(
        value(row, "restaurant_id", "restaurantId"),
        "dish.restaurant_id"
      ),
      name: requiredString(value(row, "name"), "dish.name"),
      vegType: rawType as VegType,
      jainFriendly: booleanValue(
        value(row, "jain_friendly", "jainFriendly")
      ),
      spiceLevel: numberValue(
        value(row, "spice_level", "spiceLevel"),
        "dish.spiceLevel"
      ),
      allergens: stringArray(value(row, "allergens")),
      price: numberValue(value(row, "price"), "dish.price"),
      prepMinutes: numberValue(
        value(row, "prep_minutes", "prepMinutes"),
        "dish.prepMinutes"
      ),
      rating: numberValue(value(row, "rating"), "dish.rating"),
    };
  });

  console.log("Importing restaurants...");

  for (let i = 0; i < restaurantData.length; i += 500) {
    await prisma.restaurant.createMany({
      data: restaurantData.slice(i, i + 500),
      skipDuplicates: true,
    });
  }

  console.log("Restaurant import finished.");
  console.log("Importing dishes...");

  for (let i = 0; i < dishData.length; i += 500) {
    await prisma.dish.createMany({
      data: dishData.slice(i, i + 500),
      skipDuplicates: true,
    });
  }

  const restaurantCount = await prisma.restaurant.count();
  const dishCount = await prisma.dish.count();

  console.log("\n========== SEED COMPLETE ==========");
  console.log(`Restaurants in database: ${restaurantCount}`);
  console.log(`Dishes in database: ${dishCount}`);
  console.log("===================================\n");
}

main()
  .catch((error) => {
    console.error("SEED FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
