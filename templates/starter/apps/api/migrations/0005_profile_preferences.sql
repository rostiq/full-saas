-- Application-owned fields on the existing identity row. The provider name
-- remains the single profile name; no duplicate identity or default admin.
ALTER TABLE "user" ADD COLUMN profile_revision INTEGER NOT NULL DEFAULT 0
  CHECK(typeof(profile_revision)='integer' AND profile_revision BETWEEN 0 AND 9007199254740991);
-- statement-breakpoint
ALTER TABLE "user" ADD COLUMN preferred_locale TEXT CHECK(preferred_locale IS NULL OR preferred_locale IN ('en','uk'));
-- statement-breakpoint
ALTER TABLE "user" ADD COLUMN preferred_theme TEXT CHECK((preferred_theme IS NULL OR preferred_theme IN ('light','dark','system'))
  AND (preferred_locale IS NULL)=(preferred_theme IS NULL));
