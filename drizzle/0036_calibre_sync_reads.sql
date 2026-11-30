CREATE TABLE "calibre_sync_reads" (
	"calibre_id" integer PRIMARY KEY NOT NULL,
	"calibre_date_read" text,
	"calibre_listened" text,
	"ledger_read" boolean NOT NULL,
	"ledger_date_read" date,
	"ledger_listened" date
);
