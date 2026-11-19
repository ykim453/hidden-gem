CREATE TABLE proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,
  sender INTEGER NOT NULL,
  receiver INTEGER NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  code_a TEXT,
  code_b TEXT,
  used_a INTEGER NOT NULL DEFAULT 0,
  used_b INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX open_pair ON proposals(room, min(sender,receiver), max(sender,receiver)) WHERE status <> 'completed';
--> statement-breakpoint
CREATE TABLE guest_shops (room TEXT PRIMARY KEY, details TEXT NOT NULL);
