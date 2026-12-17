CREATE TABLE "album_status" (
	"album_id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'to_listen' NOT NULL,
	"rating" double precision,
	"notes" text,
	"parked_on" date,
	CONSTRAINT "album_status_status_check" CHECK ("album_status"."status" IN ('to_listen', 'listened', 'skipped', 'parked', 'not_for_me')),
	CONSTRAINT "album_status_parked_on_check" CHECK (("album_status"."parked_on" IS NOT NULL) = ("album_status"."status" = 'parked')),
	CONSTRAINT "album_status_rating_check" CHECK ("album_status"."rating" IS NULL OR ("album_status"."rating" BETWEEN 0.5 AND 5 AND "album_status"."rating" * 2 = floor("album_status"."rating" * 2)))
);
--> statement-breakpoint
CREATE TABLE "album_track_status" (
	"track_id" integer PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "album_track_status_status_check" CHECK ("album_track_status"."status" IN ('listened', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "album_tracks" (
	"id" serial PRIMARY KEY NOT NULL,
	"album_id" text NOT NULL,
	"position" integer NOT NULL,
	"recording_mbid" text NOT NULL,
	"title" text NOT NULL,
	"length_ms" integer,
	CONSTRAINT "album_tracks_album_id_position_key" UNIQUE("album_id","position"),
	CONSTRAINT "album_tracks_position_check" CHECK ("album_tracks"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "albums" (
	"id" text PRIMARY KEY NOT NULL,
	"mbid" text NOT NULL,
	"artist_id" text NOT NULL,
	"title" text NOT NULL,
	"primary_type" text,
	"secondary_types" text[] DEFAULT '{}'::text[] NOT NULL,
	"first_release_date" text,
	"release_mbid" text,
	"cover_url" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "albums_mbid_unique" UNIQUE("mbid"),
	CONSTRAINT "albums_first_release_date_check" CHECK ("albums"."first_release_date" ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$')
);
--> statement-breakpoint
CREATE TABLE "artist_follows" (
	"artist_id" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"release_types" text[] DEFAULT '{studio}'::text[] NOT NULL,
	CONSTRAINT "artist_follows_state_check" CHECK ("artist_follows"."state" IN ('want', 'listening')),
	CONSTRAINT "artist_follows_release_types_check" CHECK ("artist_follows"."release_types" <@ ARRAY['studio', 'ep', 'single', 'live', 'compilation']::text[])
);
--> statement-breakpoint
CREATE TABLE "artists" (
	"id" text PRIMARY KEY NOT NULL,
	"mbid" text NOT NULL,
	"name" text NOT NULL,
	"sort_name" text NOT NULL,
	"disambiguation" text,
	"area" text,
	"begin_year" integer,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "artists_mbid_unique" UNIQUE("mbid")
);
--> statement-breakpoint
CREATE TABLE "listen_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"album_id" text NOT NULL,
	"listened_on" date,
	"relisten_of" integer,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "musicbrainz_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"body" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "album_status" ADD CONSTRAINT "album_status_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_track_status" ADD CONSTRAINT "album_track_status_track_id_album_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."album_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_tracks" ADD CONSTRAINT "album_tracks_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artist_follows" ADD CONSTRAINT "artist_follows_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listen_events" ADD CONSTRAINT "listen_events_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listen_events" ADD CONSTRAINT "listen_events_relisten_of_listen_events_id_fk" FOREIGN KEY ("relisten_of") REFERENCES "public"."listen_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "albums_artist_id_idx" ON "albums" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "listen_events_album_id_idx" ON "listen_events" USING btree ("album_id");