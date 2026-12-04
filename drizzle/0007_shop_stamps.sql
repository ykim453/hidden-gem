CREATE TABLE stamp_programs (
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  benefit TEXT NOT NULL,
  PRIMARY KEY (room, shop_id)
);
--> statement-breakpoint
CREATE TABLE stamp_cards (
  code TEXT PRIMARY KEY NOT NULL,
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  UNIQUE (room, member_id, shop_id)
);
--> statement-breakpoint
CREATE TABLE stamp_transactions (
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  purchase_ref TEXT NOT NULL,
  card_code TEXT NOT NULL REFERENCES stamp_cards(code),
  delta INTEGER NOT NULL CHECK (delta IN (1, -10)),
  benefit TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room, shop_id, purchase_ref)
);
--> statement-breakpoint
CREATE INDEX stamp_transactions_card ON stamp_transactions(card_code);
