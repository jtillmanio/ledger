CREATE TABLE "quarter_planned" (
	"period" text PRIMARY KEY NOT NULL,
	"planned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quarter_planned_period_check" CHECK ("quarter_planned"."period" ~ '^[0-9]{4}-Q[1-4]$')
);
--> statement-breakpoint
-- Task 5.34 (TASK-210, D-212): the quarter this lands in, as an Eastern day (D-67), counts as planned, so
-- the first *Plan the next quarter* reminder is for the next one, not the quarter already under way.
INSERT INTO "quarter_planned" ("period")
VALUES (to_char((now() AT TIME ZONE 'America/New_York')::date, 'YYYY"-Q"Q'))
ON CONFLICT DO NOTHING;
