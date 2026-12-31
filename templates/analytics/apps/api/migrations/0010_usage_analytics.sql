-- Optional daily aggregate request counters, no account, session, IP, or event payload.
CREATE TABLE app_usage_daily (
  day INTEGER PRIMARY KEY CHECK(typeof(day)='integer' AND day BETWEEN 0 AND 100000000),
  workspace_reads INTEGER NOT NULL DEFAULT 0 CHECK(typeof(workspace_reads)='integer' AND workspace_reads BETWEEN 0 AND 1000000000),
  profile_reads INTEGER NOT NULL DEFAULT 0 CHECK(typeof(profile_reads)='integer' AND profile_reads BETWEEN 0 AND 1000000000),
  profile_updates INTEGER NOT NULL DEFAULT 0 CHECK(typeof(profile_updates)='integer' AND profile_updates BETWEEN 0 AND 1000000000)
);
