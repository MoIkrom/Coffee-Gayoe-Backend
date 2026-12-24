ALTER TABLE "transactions"
  ADD COLUMN "order_type" TEXT NOT NULL DEFAULT 'online',
  ADD COLUMN "delivery_address" TEXT,
  ADD COLUMN "table_number" TEXT,
  ADD COLUMN "stock_deducted" BOOLEAN NOT NULL DEFAULT false;
