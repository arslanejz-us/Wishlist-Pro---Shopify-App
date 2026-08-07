-- AlterTable
ALTER TABLE "PricingPlan" ADD COLUMN "membershipProductId" TEXT;
ALTER TABLE "PricingPlan" ADD COLUMN "membershipVariantId" TEXT;

-- AlterTable
ALTER TABLE "ProCustomer" ADD COLUMN "expiresAt" DATETIME;
