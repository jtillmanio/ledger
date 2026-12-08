CREATE TABLE "series_reviewed" (
	"series_id" text PRIMARY KEY NOT NULL,
	"decision" text NOT NULL,
	"reviewed_on" date NOT NULL,
	CONSTRAINT "series_reviewed_decision_check" CHECK ("series_reviewed"."decision" IN ('on_deck', 'skip'))
);
--> statement-breakpoint
ALTER TABLE "series_reviewed" ADD CONSTRAINT "series_reviewed_series_id_book_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."book_series"("id") ON DELETE cascade ON UPDATE no action;