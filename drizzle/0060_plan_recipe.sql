CREATE TABLE "plan_recipe" (
	"position" smallint PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"value" text,
	"count" smallint NOT NULL,
	CONSTRAINT "plan_recipe_position_check" CHECK ("plan_recipe"."position" >= 1),
	CONSTRAINT "plan_recipe_kind_check" CHECK ("plan_recipe"."kind" IN ('length', 'genre', 'reread', 'new_author', 'owned_paper', 'owned_audio')),
	CONSTRAINT "plan_recipe_value_check" CHECK (COALESCE(CASE "plan_recipe"."kind"
    WHEN 'length' THEN "plan_recipe"."value" IN ('short', 'medium', 'long')
    WHEN 'genre' THEN "plan_recipe"."value" <> ''
    ELSE "plan_recipe"."value" IS NULL END, false)),
	CONSTRAINT "plan_recipe_count_check" CHECK ("plan_recipe"."count" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "plan_recipe_once" ON "plan_recipe" USING btree ("kind",coalesce(lower("value"), ''));