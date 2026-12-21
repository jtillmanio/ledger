-- Task 5.56 (TASK-288, D-251, amending D-87): a title or author you typed is yours, and
-- book_source_names keeps what Hardcover and Calibre call such a book. Additive only: two
-- columns with a default and a new table. No view reads either (a view naming books' columns
-- names them one by one), so production's older views.sql is unaffected; load.ps1 / load.sh
-- name their \copy columns, so loaded books take the default, and books' CASCADE empties the table.
CREATE TABLE "book_source_names" (
	"book_id" text NOT NULL,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	CONSTRAINT "book_source_names_book_id_source_pk" PRIMARY KEY("book_id","source"),
	CONSTRAINT "book_source_names_source_check" CHECK ("book_source_names"."source" IN ('hardcover', 'calibre'))
);
--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "title_by_hand" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "author_by_hand" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "book_source_names" ADD CONSTRAINT "book_source_names_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;