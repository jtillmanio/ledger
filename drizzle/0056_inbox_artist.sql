ALTER TABLE "inbox" DROP CONSTRAINT "inbox_kind_check";--> statement-breakpoint
ALTER TABLE "inbox" DROP CONSTRAINT "inbox_one_link_check";--> statement-breakpoint
ALTER TABLE "inbox" DROP CONSTRAINT "inbox_linked_resolved_check";--> statement-breakpoint
ALTER TABLE "inbox" ADD COLUMN "artist_id" text;--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_kind_check" CHECK ("inbox"."kind" IS NULL OR "inbox"."kind" IN ('books', 'comics', 'watch', 'music'));--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_one_link_check" CHECK (num_nonnulls("inbox"."book_id", "inbox"."run_id", "inbox"."title_id", "inbox"."artist_id") <= 1);--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_linked_resolved_check" CHECK (("inbox"."book_id" IS NULL AND "inbox"."run_id" IS NULL AND "inbox"."title_id" IS NULL AND "inbox"."artist_id" IS NULL) OR "inbox"."resolved_at" IS NOT NULL);