CREATE INDEX "franchise_titles_title_id_idx" ON "franchise_titles" USING btree ("title_id");--> statement-breakpoint
CREATE INDEX "franchises_parent_id_idx" ON "franchises" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "franchises" ADD CONSTRAINT "franchises_tmdb_collection_id_key" UNIQUE("tmdb_collection_id");