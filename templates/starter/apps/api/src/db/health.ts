import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import { appMetadata } from './schema';

export async function checkDatabase(db: D1Database | undefined): Promise<boolean> {
  if (!db) return false;
  const rows = await drizzle(db).select({ id: appMetadata.id }).from(appMetadata).where(eq(appMetadata.id, 1)).limit(1);
  return rows.length === 1;
}
