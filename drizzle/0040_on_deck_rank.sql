-- Task 5.33 (TASK-207, D-210 amending D-37): On deck is ranked. An on_deck row
-- carries an ordinal, contiguous from 1 per user under the same deferred
-- reading_plan_quarter_order UNIQUE as a quarter; only a bare year has none.
-- Hand-edited from drizzle-kit's output: the books already On deck are numbered
-- before the new CHECK goes on, in the order Status → Up next listed them
-- (owner, TASK-207's plan gate): series name with no series last, series
-- position with none last, then title, then id. A soft-deleted book's row is
-- numbered too, so the CHECK holds for every row.
-- Down: drizzle/down/0040_on_deck_rank.sql (clears On deck's ordinals).
ALTER TABLE "reading_plan" DROP CONSTRAINT "reading_plan_ordinal_check";--> statement-breakpoint
UPDATE "reading_plan" p
SET "ordinal" = n.rn
FROM (
  SELECT rp.user_id, rp.book_id,
         row_number() OVER (PARTITION BY rp.user_id
                            ORDER BY (s.name IS NULL), s.name, b.series_position NULLS LAST, b.title, b.id) AS rn
  FROM "reading_plan" rp
  JOIN "books" b ON b.id = rp.book_id
  LEFT JOIN "book_series" s ON s.id = b.series_id
  WHERE rp.period = 'on_deck'
) n
WHERE p.user_id = n.user_id AND p.book_id = n.book_id AND p.period = 'on_deck';--> statement-breakpoint
ALTER TABLE "reading_plan" ADD CONSTRAINT "reading_plan_ordinal_check" CHECK (("reading_plan"."ordinal" IS NULL) = ("reading_plan"."period" ~ '^[0-9]{4}$'));
