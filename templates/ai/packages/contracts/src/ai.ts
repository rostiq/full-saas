import { z } from 'zod';
export const aiLimits={promptChars:1024,contextTokens:2048,outputTokens:256,outputChars:8192,userDaily:5,globalDaily:20,cooldownMs:60_000,leaseMs:120_000,dayMs:86_400_000,retained:1000} as const;
export const aiPromptSchema=z.object({prompt:z.string().trim().min(1).max(aiLimits.promptChars)}).strict();
export const aiStatusSchema=z.object({configured:z.boolean(),model:z.string().max(128).nullable(),remaining:z.number().int().min(0).max(aiLimits.userDaily),busy:z.boolean()}).strict();
export const aiAnswerSchema=z.object({text:z.string().min(1).max(aiLimits.outputChars),promptTokens:z.number().int().min(1).max(aiLimits.contextTokens),outputTokens:z.number().int().min(1).max(aiLimits.outputTokens)}).strict();
export type AiStatus=z.infer<typeof aiStatusSchema>;
export type AiAnswer=z.infer<typeof aiAnswerSchema>;
