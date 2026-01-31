-- DropIndex
DROP INDEX IF EXISTS "User_companyId_idx";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_companyId_fkey";

-- AlterTable
ALTER TABLE "User" DROP COLUMN IF EXISTS "linkedin";
ALTER TABLE "User" DROP COLUMN IF EXISTS "companyId";
