import { z } from 'zod';
export const storageMaxBytes=64*1024;
export const storageMaxFiles=10;
export const storageNameSchema=z.string().min(1).max(80).refine(value=>
  value===value.trim()&&value===value.normalize('NFC')&&value!=='.'&&value!=='..'&&!/[/\\\p{Cc}\p{Cf}\uD800-\uDFFF]/u.test(value));
export const storageIdSchema=z.uuid();
export const storageFileSchema=z.object({id:storageIdSchema,name:storageNameSchema,size:z.number().int().min(1).max(storageMaxBytes),createdAt:z.number().int().positive().max(8_640_000_000_000_000)}).strict();
export const storageListSchema=z.object({files:z.array(storageFileSchema).max(storageMaxFiles)}).strict();
export const storageDeleteSchema=z.object({id:storageIdSchema}).strict();
export const storageDeletedSchema=z.object({id:storageIdSchema,deleted:z.literal(true)}).strict();
export type StorageFile=z.infer<typeof storageFileSchema>;
