CREATE TABLE demo_coupons (
  id INTEGER PRIMARY KEY,
  room TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  source_shop INTEGER NOT NULL,
  target_shop INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  discount_amount INTEGER NOT NULL CHECK(discount_amount>0),
  min_spend INTEGER NOT NULL CHECK(min_spend>=discount_amount),
  referral_points INTEGER NOT NULL CHECK(referral_points>=0),
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  used_at TEXT,
  redeemed_by TEXT REFERENCES members(id),
  sale_amount INTEGER,
  UNIQUE(room,member_id,source_shop,target_shop)
);
--> statement-breakpoint
CREATE INDEX demo_coupon_wallet ON demo_coupons(room,member_id,id);
--> statement-breakpoint
CREATE TABLE demo_referral_credits (
  coupon_id INTEGER PRIMARY KEY REFERENCES demo_coupons(id),
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  points INTEGER NOT NULL CHECK(points>=0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX demo_referral_shop ON demo_referral_credits(room,shop_id);
