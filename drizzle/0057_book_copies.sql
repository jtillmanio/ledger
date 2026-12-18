-- Task 5.53 (TASK-279, D-249, D-255): a book can have several copies of one format,
-- each with a name or none, and a listen can say which it was. Hand-edited from
-- drizzle-kit's output: every owned_copies row becomes an unnamed `own` copy before
-- the old table goes. No view reads either table, and adding read_events.copy_id
-- touches none of the views that read read_events.
-- Down: drizzle/down/0057_book_copies.sql (one copy per format, names lost).
CREATE TABLE "book_copies" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" text NOT NULL,
	"format" text NOT NULL,
	"name" text,
	"state" text DEFAULT 'own' NOT NULL,
	CONSTRAINT "book_copies_format_check" CHECK ("book_copies"."format" IN ('physical', 'audio')),
	CONSTRAINT "book_copies_state_check" CHECK ("book_copies"."state" IN ('own', 'want')),
	CONSTRAINT "book_copies_name_check" CHECK ("book_copies"."name" <> '')
);
--> statement-breakpoint
ALTER TABLE "read_events" ADD COLUMN "copy_id" integer;--> statement-breakpoint
ALTER TABLE "book_copies" ADD CONSTRAINT "book_copies_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "book_copies_book_format_name_idx" ON "book_copies" USING btree ("book_id","format",lower(coalesce("name", '')));--> statement-breakpoint
ALTER TABLE "read_events" ADD CONSTRAINT "read_events_copy_id_book_copies_id_fk" FOREIGN KEY ("copy_id") REFERENCES "public"."book_copies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO "book_copies" ("book_id", "format") SELECT "book_id", "format" FROM "owned_copies" ORDER BY "book_id", "format";--> statement-breakpoint
DROP TABLE "owned_copies" CASCADE;
