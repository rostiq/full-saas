import { z } from 'zod';
export const googleStatusSchema=z.object({enabled:z.boolean()}).strict();
export const googleStartSchema=z.object({url:z.url().max(4096)}).strict();
