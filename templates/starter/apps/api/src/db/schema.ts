import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const appMetadata = sqliteTable('app_metadata', {
  id: integer('id').primaryKey(),
  channel: text('channel').notNull(),
});

// The provider owns its private auth schema, captured in reviewed migration 0002.
export const authLocalMail=sqliteTable('auth_local_mail',{
  id:text('id').notNull().primaryKey(),recipient:text('recipient').notNull(),
  purpose:text('purpose',{enum:['verify_email','reset_password']}).notNull(),url:text('url').notNull(),
  createdAt:integer('created_at').notNull(),expiresAt:integer('expires_at').notNull(),
},t=>[
  index('auth_local_mail_expiry_idx').on(t.expiresAt,t.createdAt),
  check('auth_local_mail_purpose',sql`${t.purpose} IN ('verify_email','reset_password')`),
  check('auth_local_mail_expiry',sql`${t.expiresAt}>${t.createdAt}`),
]);
