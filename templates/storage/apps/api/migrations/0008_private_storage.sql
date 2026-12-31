-- Optional local small-file storage. Explicit owner-scoped file deletion only;
-- no background job, shared public link or cascade deletion.
CREATE TABLE app_private_file (
  file_id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  file_name TEXT NOT NULL CHECK(length(file_name) BETWEEN 1 AND 80),
  size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 1 AND 65536),
  content BLOB NOT NULL CHECK(typeof(content)='blob' AND length(content)=size_bytes),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0)
);
-- statement-breakpoint
CREATE INDEX app_private_file_owner_idx ON app_private_file(owner_user_id,created_at DESC,file_id DESC);
-- statement-breakpoint
CREATE TRIGGER app_private_file_quota BEFORE INSERT ON app_private_file
WHEN (SELECT count(*) FROM app_private_file WHERE owner_user_id=NEW.owner_user_id)>=10
BEGIN SELECT RAISE(ABORT,'private storage quota'); END;
-- statement-breakpoint
CREATE TRIGGER app_private_file_immutable BEFORE UPDATE ON app_private_file
BEGIN SELECT RAISE(ABORT,'private file immutable'); END;
