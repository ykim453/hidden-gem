ALTER TABLE visitor_coupons ADD COLUMN purchase_amount INTEGER
  CHECK (purchase_amount IS NULL OR
         (typeof(purchase_amount) = 'integer' AND purchase_amount BETWEEN 1 AND 100000000));
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN discount_amount INTEGER
  CHECK ((purchase_amount IS NULL AND discount_amount IS NULL) OR
         (used_at IS NOT NULL AND purchase_amount IS NOT NULL AND
          typeof(discount_amount) = 'integer' AND discount_amount BETWEEN 1 AND purchase_amount));
