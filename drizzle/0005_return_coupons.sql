ALTER TABLE demo_coupons ADD COLUMN expires_at TEXT;
--> statement-breakpoint
ALTER TABLE demo_coupons ADD COLUMN source_sale_amount INTEGER;
--> statement-breakpoint
UPDATE demo_coupons SET expires_at=datetime(issued_at,'+14 days') WHERE expires_at IS NULL;
--> statement-breakpoint
CREATE TABLE demo_return_coupons (
  id INTEGER PRIMARY KEY,
  parent_coupon_id INTEGER NOT NULL UNIQUE REFERENCES demo_coupons(id),
  room TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  source_shop INTEGER NOT NULL,
  target_shop INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  discount_amount INTEGER NOT NULL CHECK(discount_amount>0),
  min_spend INTEGER NOT NULL CHECK(min_spend>=discount_amount),
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  redeemed_by TEXT REFERENCES members(id),
  sale_amount INTEGER
);
--> statement-breakpoint
CREATE INDEX demo_return_wallet ON demo_return_coupons(room,member_id,id);
