import { betterAuth } from 'better-auth';
import { drizzle } from 'drizzle-orm/d1';
import { authLocalMail } from '../../db/schema';
import { localAuthOrigin,mailLifetimeSeconds } from './config';

import { issueRecovery,type RecoveryClaim } from './recovery';

type ProviderConfig={db:D1Database;secret:string;recovery?:RecoveryClaim};

/** Only the local Hono boundary invokes this provider; the raw handler is not mounted. */
export function createLocalAuthProvider({db,secret,recovery}:ProviderConfig){
  return betterAuth({
    database:db, baseURL:localAuthOrigin, secret,
    trustedOrigins:[localAuthOrigin],
    telemetry:{enabled:false},logger:{disabled:true},
    // Non-API errors must reach the guarded application boundary; otherwise
    // the provider's router can print raw exception data despite disabled logger.
    onAPIError:{throw:true},
    advanced:{useSecureCookies:false,ipAddress:{ipAddressHeaders:['x-full-saas-local-peer']}},
    // The D1 credential trigger revokes sessions atomically with the guarded
    // password write, rather than deleting sessions before an unproven write.
    emailAndPassword:{enabled:true,requireEmailVerification:true,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128,revokeSessionsOnPasswordReset:false,resetPasswordTokenExpiresIn:mailLifetimeSeconds,
      async sendResetPassword(data){await issueRecovery(db,data)},
    },
    account:{additionalFields:{recoveryOperationId:{type:'string',required:false,input:false,returned:false,fieldName:'recovery_operation_id'}}},
    databaseHooks:{account:{
      create:{async before(account){if(recovery&&account.providerId==='credential')throw Error('Recovery must not create a credential')}},
      update:{async before(account){
        if(account.password===undefined)return;
        if(!recovery)throw Error('Recovery requires a claimed grant');
        return {data:{...account,recoveryOperationId:recovery.operation_id}};
      }},
    }},
    emailVerification:{
      sendOnSignUp:true,autoSignInAfterVerification:false,expiresIn:mailLifetimeSeconds,
      async sendVerificationEmail({user,url}){
        const parsed=new URL(url);
        if(parsed.origin!==localAuthOrigin||parsed.pathname!=='/api/auth/verify-email')throw Error('Invalid local verification URL');
        const now=Date.now();
        await drizzle(db).insert(authLocalMail).values({
          id:crypto.randomUUID(),recipient:user.email,purpose:'verify_email',url,createdAt:now,expiresAt:now+mailLifetimeSeconds*1000,
        });
      },
    },
    session:{cookieCache:{enabled:false}},
    rateLimit:{enabled:true,storage:'database',window:60,max:100},
    verification:{storeIdentifier:'hashed'},
  });
}
export type LocalAuthProvider=ReturnType<typeof createLocalAuthProvider>;
