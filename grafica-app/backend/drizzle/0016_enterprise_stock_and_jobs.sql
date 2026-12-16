ALTER TABLE print_jobs ADD COLUMN copies integer;--> statement-breakpoint
ALTER TABLE print_jobs ADD COLUMN paper_profile text;--> statement-breakpoint
ALTER TABLE print_jobs ADD COLUMN tray text;--> statement-breakpoint
ALTER TABLE print_jobs ADD COLUMN automation_source text;--> statement-breakpoint
ALTER TABLE print_jobs ADD COLUMN stock_item_id text REFERENCES stock_items(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS print_jobs_stock_item_idx ON print_jobs(stock_item_id);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS stock_transactions_source_ref_uq
  ON stock_transactions(source, source_ref)
  WHERE source IS NOT NULL AND source_ref IS NOT NULL;
