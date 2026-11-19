CREATE TABLE discoveries (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, nickname TEXT NOT NULL,
  shop_id INTEGER NOT NULL, headline TEXT NOT NULL, reason TEXT NOT NULL, photo TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX discovery_room ON discoveries(room, id);
--> statement-breakpoint
CREATE TABLE discoveries_shops (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, name TEXT NOT NULL, district TEXT NOT NULL, category TEXT NOT NULL,
  address TEXT NOT NULL, UNIQUE(room,name,district)
);
--> statement-breakpoint
CREATE TABLE discovery_reactions (
  room TEXT NOT NULL, post_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, actor TEXT NOT NULL, kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(room,post_id,actor,kind)
);
--> statement-breakpoint
CREATE TABLE access_reports (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, shop_id INTEGER NOT NULL, device TEXT NOT NULL,
  details TEXT NOT NULL, photo TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE access_checks (
  report_id INTEGER NOT NULL REFERENCES access_reports(id), device TEXT NOT NULL, PRIMARY KEY(report_id,device)
);
--> statement-breakpoint
CREATE TABLE threads (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, district TEXT NOT NULL, category TEXT NOT NULL,
  nickname TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE replies (
  id INTEGER PRIMARY KEY, thread_id INTEGER NOT NULL REFERENCES threads(id), nickname TEXT NOT NULL, body TEXT NOT NULL
);
