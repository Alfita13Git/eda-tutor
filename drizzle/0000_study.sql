CREATE TABLE study_records (
  name TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  rev INTEGER NOT NULL UNIQUE,
  writer TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE tutor_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  created INTEGER NOT NULL,
  status TEXT NOT NULL,
  payload TEXT,
  answer TEXT
);
--> statement-breakpoint
CREATE TABLE tutor_health (id INTEGER PRIMARY KEY, updated INTEGER NOT NULL);
