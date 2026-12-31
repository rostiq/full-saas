import { defaultFeatureFlags,featureFlagsSchema,type FeatureFlags } from '@full-saas/contracts';

export function flagsForIdentity(value:unknown):FeatureFlags{
  if(!value||typeof value!=='object'||!('featureFlags' in value))return {...defaultFeatureFlags};
  const parsed=featureFlagsSchema.safeParse(value.featureFlags);
  return parsed.success?parsed.data:{...defaultFeatureFlags};
}
