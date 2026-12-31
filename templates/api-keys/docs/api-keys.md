# Optional scoped API keys

Generate with `--modules api-keys`; compatible with the other opt-in modules. Local-only authenticated account management at /app/api-keys. An explicit 0009 migration stores immutable key metadata, SHA-256 digest of a server-generated 32-byte random bearer, and an append-only revocation timestamp. The secret is returned once in a private no-store issuance response, held only in component memory until dismiss/unmount, and copied only by an explicit action. No raw key is persisted or logged. Use a password manager/secret store; never commit the token or put it in a URL.

The sole initial scope is `profile:read`, with a dedicated endpoint returning only the key owner's ID/name and scope. Example for a local verified synthetic development account (replace the placeholder yourself):

```sh
curl -H 'Authorization: Bearer <YOUR_API_TOKEN>' http://127.0.0.1:8787/api/token/profile
```

The token endpoint does not accept cookie fallback, query parameters, another owner's ID, or mutation methods; ordinary app/auth/admin endpoints still require their own verified cookie session. Every management query/write includes the exact current verified active persisted scope. Every token request checks the indexed digest, current verified and active account, credential revision, expiry and revocation in the same SQL read. Password change or suspension invalidates previously issued keys, even after reactivation; simply logging out of a browser does not invalidate a key intended for independent automation. An explicit revoke is immediate and irreversible; repeat revoke is an idempotent receipt, no deletion or secret recovery. Administrators cannot list or revoke other owners' keys.

A key expires after 30 days. At most five currently active keys and twenty total retained metadata records per account; atomic quota guard and no automatic cleanup. An operator must review a retention policy before changing these limits. No extra account, infrastructure or paid dependency. This module inherits local-only auth configuration; real hosted bearer API needs separate capacity, transport, abuse/rate and lifecycle review. Restore files contain credential digests and private metadata and must remain protected. Existing projects need a reviewed explicit migration; no auto-overwrite or real deployment.

Native D1 fixture tests cover exact digest/one-time output, scope separation, quota, invalid and expired tokens, state/revision/suspension reactivation, cross-owner and stale-session rejection, immutable revocation and restore; browser exercises actual issuance/dismiss and revoke against a synthetic local account.
