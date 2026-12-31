import { apiKeyTokenSchema } from '@full-saas/contracts';
import { digestOpaqueSecret,generateOpaqueSecret } from '../auth/opaque-secret';
export const digestKey=digestOpaqueSecret;
export async function generateApiKey(){
  const {token,digest}=await generateOpaqueSecret('fsak_');
  return {token:apiKeyTokenSchema.parse(token),digest};
}
export function parseBearer(header:string|null){
  const match=header?.match(/^Bearer (fsak_[A-Za-z0-9_-]{43})$/u);
  return match?.[1]??null;
}
