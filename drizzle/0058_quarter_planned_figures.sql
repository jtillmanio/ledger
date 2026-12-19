-- Task 5.62 (TASK-302, D-253, D-256): what Done planning recorded, and what the quarter's close carried.
-- Nothing is filled in: a quarter recorded before this keeps NULL in all three.
ALTER TABLE "quarter_planned" ADD COLUMN "books" integer;--> statement-breakpoint
ALTER TABLE "quarter_planned" ADD COLUMN "words" bigint;--> statement-breakpoint
ALTER TABLE "quarter_planned" ADD COLUMN "carried" integer;--> statement-breakpoint
ALTER TABLE "quarter_planned" ADD CONSTRAINT "quarter_planned_figures_check" CHECK (num_nonnulls("quarter_planned"."books", "quarter_planned"."words", "quarter_planned"."carried") IN (0, 3));