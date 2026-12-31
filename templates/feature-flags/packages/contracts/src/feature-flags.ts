import { z } from 'zod';

// Only explicitly declared non-sensitive presentation flags may be sent to clients.
export const featureFlagsSchema=z.object({workspaceTips:z.boolean()}).strict();
export type FeatureFlags=z.infer<typeof featureFlagsSchema>;
export const defaultFeatureFlags:Readonly<FeatureFlags>=Object.freeze({workspaceTips:false});
