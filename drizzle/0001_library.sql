CREATE TABLE eda_files (
 path TEXT PRIMARY KEY NOT NULL,
 hash TEXT NOT NULL,
 size INTEGER NOT NULL,
 modified INTEGER NOT NULL,
 updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX eda_hash ON eda_files(hash);
--> statement-breakpoint
CREATE TABLE eda_log (
 rev INTEGER PRIMARY KEY,
 time INTEGER NOT NULL,
 field TEXT NOT NULL,
 device TEXT NOT NULL,
 detail TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE eda_packets (
 id TEXT PRIMARY KEY NOT NULL,
 task INTEGER NOT NULL,
 created INTEGER NOT NULL,
 prompt TEXT NOT NULL,
 label TEXT NOT NULL,
 has_image INTEGER NOT NULL,
 response TEXT
);
