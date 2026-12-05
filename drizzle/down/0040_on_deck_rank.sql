-- Reverses 0040_on_deck_rank.sql. Run by hand, in one transaction so a failure
-- leaves nothing half-reverted:
--   psql "$URL" -1 -v ON_ERROR_STOP=1 -f drizzle/down/0040_on_deck_rank.sql
-- drizzle-kit does not run it; delete 0040's row from
-- drizzle.__drizzle_migrations before migrating up again. No view depends on
-- the CHECK, so etl/views.sql needn't be re-applied.
--
-- On deck's order has no home before 0040 (D-37: On deck unordered), so its
-- ordinals are cleared and the old CHECK, an ordinal only on a quarter, goes
-- back. Every other row is untouched. The next up numbers On deck again by
-- series, position and title, so it is 1…N either way, though not in an order
-- the owner set since.
ALTER TABLE "reading_plan" DROP CONSTRAINT "reading_plan_ordinal_check";
UPDATE "reading_plan" SET "ordinal" = NULL WHERE "period" = 'on_deck';
ALTER TABLE "reading_plan" ADD CONSTRAINT "reading_plan_ordinal_check" CHECK (("reading_plan"."ordinal" IS NULL) = ("reading_plan"."period" !~ '-Q'));
