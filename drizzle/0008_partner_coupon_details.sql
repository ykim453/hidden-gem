ALTER TABLE visitor_coupons ADD COLUMN issuer_shop INTEGER;
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN issuer_name TEXT;
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN target_name TEXT;
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN expires_at TEXT;
