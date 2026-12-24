ALTER TABLE "transactions"
  ADD COLUMN "order_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "midtrans_order_id" TEXT;

UPDATE "transactions"
SET "midtrans_order_id" = "id"::TEXT;

ALTER TABLE "transactions"
  ALTER COLUMN "midtrans_order_id" SET NOT NULL,
  ALTER COLUMN "order_id" DROP DEFAULT;

CREATE UNIQUE INDEX "transactions_order_id_key" ON "transactions"("order_id");
CREATE UNIQUE INDEX "transactions_midtrans_order_id_key" ON "transactions"("midtrans_order_id");

ALTER TABLE "transactions"
  DROP CONSTRAINT "transactions_user_id_fkey",
  ADD CONSTRAINT "transactions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
