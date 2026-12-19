/*
  Warnings:

  - You are about to drop the column `fileId` on the `ProductDownload` table. All the data in the column will be lost.
  - Added the required column `url` to the `ProductDownload` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "isFeatured" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ProductDownload" DROP COLUMN "fileId",
ADD COLUMN     "url" TEXT NOT NULL;
