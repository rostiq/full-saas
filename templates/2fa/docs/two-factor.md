# Two-factor authentication (local starter)

The optional `2fa` module uses the pinned Better Auth TOTP and encrypted backup-code provider; it does not enable SMS, trusted-device bypass, email delivery, or an external identity service. Google-only identities are separate and do not enroll local password TOTP.

The application boundary must bind each sign-in challenge to the current credential revision and active verified account, with no issued bearer returned until the provider has verified the additional factor. Changing factor state revokes existing sessions and credentials scoped to the old revision. Enrollment and removal use an exclusive per-user operation record, not a time-expiring lease that could permit a paused provider mutation to race a newer one. A process crash that leaves such a record requires investigation and explicit local operator recovery, not automatic unlock.

## Local workflow

1. Sign in with a verified, active password account. Open Settings → Security.
2. Enter the account password, add the provided Base32 secret (or setup link) to your authenticator, and save the displayed backup codes offline. Do not log, publish, or share either.
3. Confirm a current six-digit authenticator code. Confirmation atomically activates the factor and revokes prior sessions. An incomplete setup does not activate the factor; starting setup again replaces the pending secret.
4. At the next password sign-in, complete the separate five-minute factor challenge with an authenticator code or one unused backup code. Each successful TOTP code is rejected on reuse within the replay window; use the next code if necessary. No trusted-device cookie is accepted.
5. To disable, use a fresh authenticated session, the account password and a new authenticator code. Password recovery alone never disables 2FA. If you lose both the authenticator and all backup codes, there is no automatic bypass or self-service factor reset.

The pinned provider owns TOTP verification, encrypted secret/backup storage, challenge attempt limits and backup-code consumption. The wrapper owns exact account-revision binding, the exclusive state-change operation, scoped cookies, replay receipts and the existing access gates. Keep the same auth encryption secret when restoring a legitimate local database; the synthetic restore test verifies encrypted data and trigger behavior without using real users or remote infrastructure.
