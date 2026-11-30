CREATE TABLE IF NOT EXISTS shop_information (
  room TEXT NOT NULL,
  shop_id INTEGER NOT NULL,
  details TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room, shop_id)
);
