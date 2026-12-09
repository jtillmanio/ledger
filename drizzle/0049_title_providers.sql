CREATE TABLE "title_provider_checks" (
	"title_id" text NOT NULL,
	"region" text DEFAULT 'US' NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "title_provider_checks_title_id_region_pk" PRIMARY KEY("title_id","region")
);
--> statement-breakpoint
CREATE TABLE "title_providers" (
	"title_id" text NOT NULL,
	"region" text DEFAULT 'US' NOT NULL,
	"provider" text NOT NULL,
	"kind" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "title_providers_title_id_region_provider_kind_pk" PRIMARY KEY("title_id","region","provider","kind"),
	CONSTRAINT "title_providers_kind_check" CHECK ("title_providers"."kind" IN ('flatrate', 'free', 'ads', 'rent', 'buy'))
);
--> statement-breakpoint
ALTER TABLE "title_provider_checks" ADD CONSTRAINT "title_provider_checks_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_providers" ADD CONSTRAINT "title_providers_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;