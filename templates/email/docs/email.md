# Optional local transactional email delivery

`--modules email` adds a real Resend HTTPS adapter and a local D1 delivery ledger. Selecting the module does **not** send messages, create accounts, provision services, store an API key, or activate hosted authentication. Core auth remains local-only. The existing `auth_local_mail` outbox remains the single source of truth; the operator chooses one current verification or recovery message, not arbitrary recipients or message text.

## Explicit setup

Use a dedicated authorized development inbox and a Resend-verified sending address/domain. Check the current provider plan and limits before enabling sending; the module does not require a paid service or promise a free account. Obtain a sending-only API key yourself, configure it as a process environment secret, and disable provider click tracking for auth links. Do not commit credentials or use a production inbox or domain without a separate deployment/security review.

Set these environment variables in the shell running the local operator:

- `FULL_SAAS_EMAIL_MODE=resend-local`
- `FULL_SAAS_EMAIL_FROM`: verified plain sender email address
- `FULL_SAAS_EMAIL_RECIPIENT`: exactly one lowercase authorized development inbox
- `FULL_SAAS_RESEND_API_KEY`: sending-only secret (required only for an explicit send)

Run normal local D1 migrations and generate an auth message through the local app. Then:

```sh
npm run auth:deliver-mail -- --list
npm run auth:deliver-mail -- --id <uuid>
npm run auth:deliver-mail -- --id <uuid> --send
npm run auth:deliver-mail -- --receipt <uuid>
```

The list, preview and receipt lookup do not write or call the provider; they show IDs, purpose, expiry and status only. The explicit `--send` transmits the selected item's auth link to the configured provider and inbox. It is still a loopback link and works only on the machine running the local application. No automatic dispatch or public mail API is mounted.

The adapter validates current account/recovery grant, expiry, exact local URL and inbox, then atomically claims a durable receipt. Limits are 3 attempts/hour, 10/day across the local database, at most 3 attempts per message and 1000 retained receipts. It uses a fixed HTTPS endpoint, bounded response reads, no redirect, a deterministic request digest and a stable provider idempotency key. A transient or uncertain result can be retried with the same ID and unchanged configuration after the 30-second lease, only while the original mail is current. Accepted/rejected receipts are immutable, and no raw mail body, auth link, API key or recipient is copied to the receipt/log. Acceptance is a provider receipt, not proof of inbox delivery. The receipt lookup remains available for the same configured inbox after a message expires or is used, without returning its URL or provider response.

Primary provider references: [send API](https://resend.com/docs/api-reference/emails/send-email), [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys), [sending-only keys](https://resend.com/docs/dashboard/api-keys/permissions). Tests use synthetic HTTP transport and isolated D1; no external email was sent during development.
