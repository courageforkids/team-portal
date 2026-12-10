ALTER TABLE "messages" ADD COLUMN "client_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "messages_author_client_uq" ON "messages" USING btree ("author_id","client_id");