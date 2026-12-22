-- Task 5.57 (TASK-291, D-252): where a release date came from, and its last move. Additive only: three nullable
-- columns, so production's older views.sql (which names releases' columns one by one) is unaffected. Every date
-- there today was typed. A date with no source stays legal, and counts as typed: the app as last released writes
-- one between this migration and the promotion. One write of that app fails until then, rolling back whole: adding
-- a book removed from Coming out again with No date yet, which empties the date and leaves the source (a CHECK).
ALTER TABLE "releases" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "releases" ADD COLUMN "was_date" text;--> statement-breakpoint
ALTER TABLE "releases" ADD COLUMN "moved_on" date;--> statement-breakpoint
UPDATE "releases" SET "source" = 'hand' WHERE "release_date" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "releases" ADD CONSTRAINT "releases_source_check" CHECK ("releases"."source" IS NULL OR ("releases"."source" IN ('hardcover', 'hand') AND "releases"."release_date" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "releases" ADD CONSTRAINT "releases_moved_check" CHECK (("releases"."was_date" IS NULL) = ("releases"."moved_on" IS NULL));