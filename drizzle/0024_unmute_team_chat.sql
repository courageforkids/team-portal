-- One-time reset: turn phone alerts back on for everyone in the "Everyone" team chat.
-- People can still mute it again afterwards.
UPDATE "conversation_members" SET "muted" = false
WHERE "muted" = true
  AND "conversation_id" IN (SELECT "id" FROM "conversations" WHERE "kind" = 'team');
