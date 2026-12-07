CREATE TABLE "franchise_titles" (
	"franchise_id" text NOT NULL,
	"title_id" text NOT NULL,
	"release_ordinal" integer,
	"chronology_ordinal" integer,
	CONSTRAINT "franchise_titles_franchise_id_title_id_pk" PRIMARY KEY("franchise_id","title_id")
);
--> statement-breakpoint
CREATE TABLE "franchises" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"parent_id" text,
	"tmdb_collection_id" integer,
	"poster_path" text,
	"note" text,
	"hue" smallint,
	CONSTRAINT "franchises_hue_check" CHECK ("franchises"."hue" BETWEEN 1 AND 8)
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" text PRIMARY KEY NOT NULL,
	"tmdb_id" integer NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "people_tmdb_id_unique" UNIQUE("tmdb_id")
);
--> statement-breakpoint
CREATE TABLE "season_status" (
	"season_id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'to_watch' NOT NULL,
	"started_on" date,
	"watched_on" date,
	"rating" double precision,
	"notes" text,
	CONSTRAINT "season_status_status_check" CHECK ("season_status"."status" IN ('to_watch', 'watching', 'watched'))
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" text PRIMARY KEY NOT NULL,
	"title_id" text NOT NULL,
	"season_number" integer NOT NULL,
	"name" text,
	"episode_count" integer,
	"air_year" integer,
	"overview" text,
	"poster_path" text,
	CONSTRAINT "seasons_title_id_season_number_key" UNIQUE("title_id","season_number")
);
--> statement-breakpoint
CREATE TABLE "shelf_titles" (
	"shelf_id" text NOT NULL,
	"title_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"note" text,
	CONSTRAINT "shelf_titles_shelf_id_title_id_pk" PRIMARY KEY("shelf_id","title_id")
);
--> statement-breakpoint
CREATE TABLE "title_credits" (
	"title_id" text NOT NULL,
	"person_id" text NOT NULL,
	"role" text NOT NULL,
	"ordinal" integer,
	CONSTRAINT "title_credits_title_id_person_id_role_pk" PRIMARY KEY("title_id","person_id","role"),
	CONSTRAINT "title_credits_role_check" CHECK ("title_credits"."role" IN ('director', 'creator', 'cast')),
	CONSTRAINT "title_credits_ordinal_check" CHECK ("title_credits"."role" <> 'cast' OR ("title_credits"."ordinal" IS NOT NULL AND "title_credits"."ordinal" BETWEEN 1 AND 10))
);
--> statement-breakpoint
CREATE TABLE "title_status" (
	"title_id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"status" text,
	"watched_on" date,
	"rating" double precision,
	"notes" text,
	"parked_on" date,
	CONSTRAINT "title_status_status_check" CHECK (
    ("title_status"."kind" = 'movie' AND "title_status"."status" IS NOT NULL AND "title_status"."status" IN ('to_watch', 'watching', 'watched', 'dropped', 'parked'))
    OR ("title_status"."kind" = 'tv' AND ("title_status"."status" IS NULL OR "title_status"."status" IN ('dropped', 'parked')))),
	CONSTRAINT "title_status_parked_on_check" CHECK (("title_status"."parked_on" IS NOT NULL) = ("title_status"."status" IS NOT DISTINCT FROM 'parked'))
);
--> statement-breakpoint
CREATE TABLE "titles" (
	"id" text PRIMARY KEY NOT NULL,
	"tmdb_id" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"overview" text,
	"release_year" integer,
	"runtime" integer,
	"tmdb_status" text,
	"genres" text[],
	"networks" text[],
	"studios" text[],
	"poster_path" text,
	"backdrop_path" text,
	"imdb_id" text,
	"tmdb_collection_id" integer,
	"fetched_at" timestamp with time zone,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "titles_tmdb_id_kind_key" UNIQUE("tmdb_id","kind"),
	CONSTRAINT "titles_id_kind_key" UNIQUE("id","kind"),
	CONSTRAINT "titles_kind_check" CHECK ("titles"."kind" IN ('movie', 'tv'))
);
--> statement-breakpoint
CREATE TABLE "watch_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" text,
	"season_id" text,
	"watched_on" date,
	"rewatch_of" integer,
	"note" text,
	CONSTRAINT "watch_events_one_item_check" CHECK (num_nonnulls("watch_events"."title_id", "watch_events"."season_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "franchise_titles" ADD CONSTRAINT "franchise_titles_franchise_id_franchises_id_fk" FOREIGN KEY ("franchise_id") REFERENCES "public"."franchises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "franchise_titles" ADD CONSTRAINT "franchise_titles_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "franchises" ADD CONSTRAINT "franchises_parent_id_franchises_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."franchises"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_status" ADD CONSTRAINT "season_status_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shelf_titles" ADD CONSTRAINT "shelf_titles_shelf_id_shelves_id_fk" FOREIGN KEY ("shelf_id") REFERENCES "public"."shelves"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shelf_titles" ADD CONSTRAINT "shelf_titles_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_credits" ADD CONSTRAINT "title_credits_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_credits" ADD CONSTRAINT "title_credits_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_status" ADD CONSTRAINT "title_status_title_id_kind_titles_id_kind_fk" FOREIGN KEY ("title_id","kind") REFERENCES "public"."titles"("id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_events" ADD CONSTRAINT "watch_events_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_events" ADD CONSTRAINT "watch_events_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_events" ADD CONSTRAINT "watch_events_rewatch_of_watch_events_id_fk" FOREIGN KEY ("rewatch_of") REFERENCES "public"."watch_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "title_credits_person_id_idx" ON "title_credits" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "titles_genres_idx" ON "titles" USING gin ("genres");--> statement-breakpoint
CREATE INDEX "titles_networks_idx" ON "titles" USING gin ("networks");--> statement-breakpoint
CREATE INDEX "titles_studios_idx" ON "titles" USING gin ("studios");