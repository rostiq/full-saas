# Add authentication (implementation checklist)

No auth code was enabled by this command. Choose an established OIDC provider/library compatible with the project's runtime and current budget; verify current developer documentation.

- Define public/protected routes, account lifecycle, tenant membership and role permissions.
- Use provider-supported authorization code/PKCE, state/nonce checks as applicable, validated issuer/audience/signature/expiry, exact callback URLs and secure sessions. Never write custom crypto or trust browser role claims.
- Scope every protected service and database query to a verified principal/tenant. Default deny. Guard mutations against CSRF when cookie-session based.
- Add negative tests for absent/expired auth, wrong role, cross-tenant IDs, logout/revocation, unsafe redirects, and cookie behavior.
- Make staging/provider credentials isolated from production. Set secrets using approved environment secret management; do not commit credentials.
- Verify onboarding/recovery and owner approval behavior if needed. Get explicit approval for account setup or any paid spend.
