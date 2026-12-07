CREATE TABLE IF NOT EXISTS shop_pins (
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  pin_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room, shop_id)
);
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN short_code TEXT;
--> statement-breakpoint
ALTER TABLE visitor_coupons ADD COLUMN pin_attempts INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS visitor_coupons_short_code_unique
  ON visitor_coupons(room, short_code)
  WHERE short_code IS NOT NULL;
