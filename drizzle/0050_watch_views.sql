CREATE TABLE "watch_view_titles" (
	"view_id" text NOT NULL,
	"title_id" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "watch_view_titles_view_id_title_id_pk" PRIMARY KEY("view_id","title_id"),
	CONSTRAINT "watch_view_titles_kind_check" CHECK ("watch_view_titles"."kind" IN ('added', 'removed'))
);
--> statement-breakpoint
CREATE TABLE "watch_views" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "watch_view_titles" ADD CONSTRAINT "watch_view_titles_view_id_watch_views_id_fk" FOREIGN KEY ("view_id") REFERENCES "public"."watch_views"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_view_titles" ADD CONSTRAINT "watch_view_titles_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;