-- Orders are collected from the campus shop; there is no delivery.

-- Rename (not drop/recreate) so existing orders keep their status.
ALTER TYPE "OrderStatus" RENAME VALUE 'SHIPPED' TO 'READY_FOR_PICKUP';
ALTER TYPE "OrderStatus" RENAME VALUE 'DELIVERED' TO 'PICKED_UP';

-- No shipping fee any more (every existing order had 0, totals are unchanged).
ALTER TABLE "Order" DROP COLUMN "shipping";

-- Kept for orders placed before pickup; new orders leave it empty.
ALTER TABLE "Order" ALTER COLUMN "shippingAddress" DROP NOT NULL;

-- Optional faculty / office / department buying for a group.
ALTER TABLE "Order" ADD COLUMN "department" TEXT;
CREATE INDEX "Order_department_idx" ON "Order"("department");
