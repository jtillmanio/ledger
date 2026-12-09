ALTER TABLE "reading_plan" ADD COLUMN "added_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reading_settings" ADD COLUMN "plan_view" text DEFAULT 'recommended' NOT NULL;--> statement-breakpoint
ALTER TABLE "reading_settings" ADD CONSTRAINT "reading_settings_plan_view_check" CHECK ("reading_settings"."plan_view" IN ('recommended', 'by_reason'));