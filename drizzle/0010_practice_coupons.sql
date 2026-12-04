CREATE TABLE practice_coupons (
  code TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  issuer_shop INTEGER NOT NULL,
  target_shop INTEGER NOT NULL CHECK (target_shop != issuer_shop),
  issuer_purchase INTEGER NOT NULL CHECK (typeof(issuer_purchase) = 'integer' AND issuer_purchase BETWEEN 1 AND 100000000),
  face_amount INTEGER NOT NULL CHECK (typeof(face_amount) = 'integer' AND face_amount BETWEEN 1 AND 100000000),
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+30 days')),
  used_at TEXT,
  purchase_amount INTEGER,
  discount_amount INTEGER,
  CHECK ((used_at IS NULL AND purchase_amount IS NULL AND discount_amount IS NULL) OR
         (used_at IS NOT NULL AND typeof(purchase_amount) = 'integer' AND purchase_amount BETWEEN 1 AND 100000000 AND
          typeof(discount_amount) = 'integer' AND discount_amount BETWEEN 1 AND min(face_amount, purchase_amount)))
);
