CREATE TABLE IF NOT EXISTS job_queue (
  id text PRIMARY KEY NOT NULL,
  queue_name text NOT NULL,
  idempotency_key text,
  payload_json text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 8,
  next_run_at text NOT NULL,
  locked_until text,
  last_error text,
  completed_at text,
  created_at text NOT NULL,
  updated_at text NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS job_queue_status_next_idx ON job_queue(status, next_run_at);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS job_queue_name_idx ON job_queue(queue_name);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS job_queue_idem_uq
  ON job_queue(queue_name, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
