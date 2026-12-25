/*
  Warnings:

  - A unique constraint covering the columns `[neonAuthUserId]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "neonAuthUserId" TEXT,
ALTER COLUMN "passwordHash" DROP NOT NULL,
ALTER COLUMN "city" SET DEFAULT 'Hyderabad';

-- CreateIndex
CREATE UNIQUE INDEX "User_neonAuthUserId_key" ON "User"("neonAuthUserId");
