
import { prisma } from "./prisma";
import type { NeonAuthPayload } from "../middleware/neon-auth.middleware";

export async function getOrCreateNeonUser(identity: NeonAuthPayload) {
  const neonAuthUserId = identity.sub;
  const email = identity.email?.trim().toLowerCase();

  if (!email) {
    throw new Error("Your authenticated account does not provide an email address.");
  }

  // Find an account already linked to this verified Neon identity.
  const existingUser = await prisma.user.findUnique({
    where: { neonAuthUserId },
  });

  if (existingUser) {
    return existingUser;
  }

  // Do not automatically link an existing account by email.
  // This prevents accidental account takeover or cart ownership transfer.
  const emailAlreadyExists = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (emailAlreadyExists) {
    throw new Error(
      "An account with this email already exists. Account linking requires verification."
    );
  }

  return prisma.user.create({
    data: {
      neonAuthUserId,
      email,
      name: identity.name?.trim() || null,
      city: "Hyderabad",
    },
  });
}
