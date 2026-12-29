# FullSaaS CLI development

Follow standards/modern-saas-developer/SKILL.md and relevant references. Inspect existing code, reuse existing helpers, keep JSX declarative and preserve public CLI interfaces, generated files and existing user projects. Do not overwrite existing app files, upload secrets, or provision cloud resources. Run npm run verify and npm run test:starter on the packed CLI before release; no merge until the current CI quality-gate succeeds. Production/npm publishing needs owner authorization.
