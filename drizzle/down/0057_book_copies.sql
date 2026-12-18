-- Reverses 0057_book_copies.sql. Run by hand, in one transaction so a failure
-- leaves nothing half-reverted:
--   psql "$URL" -1 -v ON_ERROR_STOP=1 -f drizzle/down/0057_book_copies.sql
-- drizzle-kit does not run it; delete 0057's row from
-- drizzle.__drizzle_migrations before migrating up again. No view reads either
-- table or read_events.copy_id, so etl/views.sql needn't be re-applied.
--
-- owned_copies holds one row per book and format, so every book keeps the formats
-- it has an `own` copy of. Lossy (owner, TASK-279's plan gate), having no home
-- before 0057: a second copy of a format, the names, the wanted copies, and which
-- copy a listen was. The reads themselves stay. The next up makes each row an
-- unnamed `own` copy again.
CREATE TABLE "owned_copies" (
	"book_id" text NOT NULL,
	"format" text NOT NULL,
	CONSTRAINT "owned_copies_book_id_format_pk" PRIMARY KEY("book_id","format"),
	CONSTRAINT "owned_copies_format_check" CHECK ("owned_copies"."format" IN ('physical', 'audio'))
);
ALTER TABLE "owned_copies" ADD CONSTRAINT "owned_copies_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
INSERT INTO "owned_copies" ("book_id", "format") SELECT DISTINCT "book_id", "format" FROM "book_copies" WHERE "state" = 'own';
ALTER TABLE "read_events" DROP COLUMN "copy_id";
DROP TABLE "book_copies";
