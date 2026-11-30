CREATE TABLE members (
 id TEXT PRIMARY KEY, nickname TEXT NOT NULL, recovery_hash TEXT UNIQUE NOT NULL
);
--> statement-breakpoint
CREATE TABLE member_sessions (
 digest TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), expires_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE ownership_requests (
 id INTEGER PRIMARY KEY, room TEXT NOT NULL, shop_id INTEGER NOT NULL, member_id TEXT NOT NULL REFERENCES members(id),
 benefit TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX claim_in_progress ON ownership_requests(room,shop_id,member_id) WHERE status='pending';
--> statement-breakpoint
CREATE UNIQUE INDEX approved_shop ON ownership_requests(room,shop_id) WHERE status='approved';
--> statement-breakpoint
CREATE UNIQUE INDEX approved_member ON ownership_requests(room,member_id) WHERE status='approved';
--> statement-breakpoint
CREATE TABLE visitor_coupons (
 id INTEGER PRIMARY KEY, room TEXT NOT NULL, proposal_id INTEGER NOT NULL REFERENCES proposals(id),
 member_id TEXT NOT NULL REFERENCES members(id), target_shop INTEGER NOT NULL, code TEXT NOT NULL UNIQUE,
 benefit TEXT NOT NULL, issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, used_at TEXT,
 UNIQUE(room,proposal_id,member_id,target_shop)
);
--> statement-breakpoint
ALTER TABLE access_checks ADD COLUMN checked_at TEXT;
--> statement-breakpoint
ALTER TABLE access_reports ADD COLUMN observed_on TEXT;
--> statement-breakpoint
ALTER TABLE threads ADD COLUMN shop_id INTEGER;
--> statement-breakpoint
ALTER TABLE replies ADD COLUMN owner_answer INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE discoveries ADD COLUMN owner_post INTEGER NOT NULL DEFAULT 0;
