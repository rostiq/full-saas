import { describe,expect,it } from 'vitest';
import { apiKeyTokenSchema,apiKeyLabelSchema } from '@full-saas/contracts';
import { generateApiKey,digestKey,parseBearer } from '../apps/api/src/features/api-keys/crypto';
describe('scoped synthetic API key format and digest',()=>{
  it('uses a 32-byte Web Crypto random secret and fixed-format SHA-256 digest',async()=>{
    const first=await generateApiKey(),second=await generateApiKey();
    expect(apiKeyTokenSchema.safeParse(first.token).success).toBe(true);
    expect(first.token===second.token).toBe(false);
    expect(first.digest===second.digest).toBe(false);
    expect(first.digest===await digestKey(first.token)).toBe(true);
    expect(first.digest.length).toBe(64);
    expect(first.digest===first.token).toBe(false);
  });
  it('requires a single exact bearer and rejects ambiguous strings',async()=>{
    const {token}=await generateApiKey();
    expect(parseBearer('Bearer '+token)===token).toBe(true);
    for(const value of [null,'Bearer','Bearer invalid','bearer '+token,'Bearer '+token+', Bearer '+token,' Bearer '+token,'Bearer '+token+' ']){
      expect(parseBearer(value)===null).toBe(true);
    }
    expect(apiKeyLabelSchema.safeParse('test\nkey').success).toBe(false);
  });
});
