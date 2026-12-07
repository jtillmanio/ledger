ALTER TABLE "inbox" DROP CONSTRAINT "inbox_one_link_check";--> statement-breakpoint
ALTER TABLE "inbox" DROP CONSTRAINT "inbox_linked_resolved_check";--> statement-breakpoint
ALTER TABLE "inbox" ADD COLUMN "title_id" text;--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_one_link_check" CHECK (num_nonnulls("inbox"."book_id", "inbox"."run_id", "inbox"."title_id") <= 1);--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_linked_resolved_check" CHECK (("inbox"."book_id" IS NULL AND "inbox"."run_id" IS NULL AND "inbox"."title_id" IS NULL) OR "inbox"."resolved_at" IS NOT NULL);