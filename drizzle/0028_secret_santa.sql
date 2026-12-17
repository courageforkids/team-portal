CREATE TABLE "santa_exchanges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"budget" text DEFAULT '' NOT NULL,
	"exchange_on" date,
	"notes" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"drawn_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "santa_participants" (
	"exchange_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"wishlist" text DEFAULT '' NOT NULL,
	"recipient_id" uuid,
	"locked_recipient_id" uuid,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "santa_participants_exchange_id_user_id_pk" PRIMARY KEY("exchange_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "santa_exchanges" ADD CONSTRAINT "santa_exchanges_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "santa_participants" ADD CONSTRAINT "santa_participants_exchange_id_santa_exchanges_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."santa_exchanges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "santa_participants" ADD CONSTRAINT "santa_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "santa_participants" ADD CONSTRAINT "santa_participants_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "santa_participants" ADD CONSTRAINT "santa_participants_locked_recipient_id_users_id_fk" FOREIGN KEY ("locked_recipient_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;