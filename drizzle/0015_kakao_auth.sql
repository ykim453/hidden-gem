ALTER TABLE members ADD COLUMN kakao_id TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX members_kakao_id ON members(kakao_id) WHERE kakao_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE oauth_states (
  state TEXT PRIMARY KEY,
  member_id TEXT REFERENCES members(id),
  return_to TEXT NOT NULL DEFAULT '/',
  expires_at TEXT NOT NULL
);
