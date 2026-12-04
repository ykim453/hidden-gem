CREATE TABLE stamp_transactions_next (
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  purchase_ref TEXT NOT NULL,
  card_code TEXT NOT NULL REFERENCES stamp_cards(code),
  delta INTEGER NOT NULL CHECK ((delta BETWEEN 1 AND 10) OR delta = -10),
  benefit TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room, shop_id, purchase_ref)
);
--> statement-breakpoint
INSERT INTO stamp_transactions_next (
  room, shop_id, purchase_ref, card_code, delta, benefit, created_at
)
SELECT
  room, shop_id, purchase_ref, card_code, delta, benefit, created_at
FROM stamp_transactions;
--> statement-breakpoint
DROP TABLE stamp_transactions;
--> statement-breakpoint
ALTER TABLE stamp_transactions_next RENAME TO stamp_transactions;
--> statement-breakpoint
CREATE INDEX stamp_transactions_card ON stamp_transactions(card_code);
