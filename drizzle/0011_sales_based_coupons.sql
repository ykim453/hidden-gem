CREATE TABLE visitor_coupons_next (
  id INTEGER PRIMARY KEY,
  room TEXT NOT NULL,
  proposal_id INTEGER NOT NULL REFERENCES proposals(id),
  member_id TEXT REFERENCES members(id),
  issued_by TEXT REFERENCES members(id),
  target_shop INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  benefit TEXT NOT NULL,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  used_at TEXT,
  issuer_shop INTEGER,
  issuer_name TEXT,
  target_name TEXT,
  expires_at TEXT,
  purchase_ref TEXT,
  issuer_purchase INTEGER CHECK (
    issuer_purchase IS NULL OR
    (typeof(issuer_purchase) = 'integer' AND issuer_purchase BETWEEN 1 AND 100000000)
  ),
  purchase_amount INTEGER CHECK (
    purchase_amount IS NULL OR
    (typeof(purchase_amount) = 'integer' AND purchase_amount BETWEEN 1 AND 100000000)
  ),
  discount_amount INTEGER CHECK (
    (purchase_amount IS NULL AND discount_amount IS NULL) OR
    (used_at IS NOT NULL AND purchase_amount IS NOT NULL AND
     typeof(discount_amount) = 'integer' AND discount_amount BETWEEN 1 AND purchase_amount)
  )
);
--> statement-breakpoint
INSERT INTO visitor_coupons_next (
  id, room, proposal_id, member_id, target_shop, code, benefit,
  issued_at, used_at, issuer_shop, issuer_name, target_name, expires_at,
  purchase_amount, discount_amount
)
SELECT
  id, room, proposal_id, member_id, target_shop, code, benefit,
  issued_at, used_at, issuer_shop, issuer_name, target_name, expires_at,
  purchase_amount, discount_amount
FROM visitor_coupons;
--> statement-breakpoint
DROP TABLE visitor_coupons;
--> statement-breakpoint
ALTER TABLE visitor_coupons_next RENAME TO visitor_coupons;
--> statement-breakpoint
CREATE UNIQUE INDEX visitor_coupons_sale_unique
  ON visitor_coupons(room, issuer_shop, purchase_ref)
  WHERE purchase_ref IS NOT NULL;
--> statement-breakpoint
CREATE INDEX visitor_coupons_issuer_idx
  ON visitor_coupons(room, issuer_shop, id DESC);
