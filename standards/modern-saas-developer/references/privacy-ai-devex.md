# Privacy, optional AI, and developer experience

Privacy: inventory data and purpose, access, retention, deletion, consent/notice needs and vendor processing; minimize collection. Design verified export and deletion workflows including backup/retention exceptions and auditability. Consult applicable current regulatory guidance; never claim legal compliance from a checklist alone.

AI functionality: opt-in only. Treat prompts and model output as untrusted; avoid sharing secrets or private data by default. Enforce tenant boundaries, budgets, rate limits, bounded retries, timeouts and human approval for consequential actions. Evaluate failure modes using synthetic test cases. Monitor cost, latency, error and output quality with redacted logs. Do not hardwire a model provider into domain logic.

Developer experience: provide one documented local-start command, lockfile, environment examples without secrets, deterministic test data, checked setup, reproducible build, stable scripts and small reviewable PRs. Keep runbooks for deploy, rollback, migrations and operational ownership. No paid services or cloud provisioning without explicit approval.
