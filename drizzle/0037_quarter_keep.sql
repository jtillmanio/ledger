CREATE TABLE "quarter_keep" (
	"period" text PRIMARY KEY NOT NULL,
	"kept_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quarter_keep_period_check" CHECK ("quarter_keep"."period" ~ '^[0-9]{4}-Q[1-4]$')
);
