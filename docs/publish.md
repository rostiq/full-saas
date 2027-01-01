# Publishing FullSaaS

## Before any release

- Confirm exact npm name with `npm view full-saas version`. A 404 indicates no public package found, not a reservation or guarantee that npm will accept the name.
- Require successful current-commit CLI and generated starter CI. Review `npm pack --dry-run` and packed contents; no credentials or private files. Verify from the actual tarball with a sample app.
- Protect main with required `quality-gate`, PR checks and appropriate reviews. Configure a protected `npm-release` environment with an owner approval.
- First publication requires the authorized npm owner to sign in, satisfy npm security/2FA policies, confirm name and review the exact tarball. Do not publish from an unverified account or transfer/store credentials in sources.
- After the first publication, configure npm trusted publishing for the GitHub repository and `release.yml`, environment `npm-release`. Use OIDC and npm 11.5.1+; no long-lived token in CI. Check current npm docs: https://docs.npmjs.com/trusted-publishers/
- Only after explicit owner approval, dispatch the release workflow from the reviewed main revision with both the matching version and exact source SHA. CI and the release verifier pack once, test that exact tarball, bind its version/source/SHA-256/SHA-512 integrity and byte length to a manifest, and verify the same bytes after starter tests. The protected publish job downloads that artifact and rechecks the manifest against the tested job output before publishing its exact filename. Before dispatch, confirm branch protection, required reviewer protection on the npm-release environment, and the npm trusted publisher binding to this repository/workflow/environment are actually configured. Never publish if required checks are pending/failing, scope is unapproved or the trusted publishing configuration cannot be confirmed.
- Verify `npm view full-saas version` and generate a disposable project using the released command. Announce only after the registry confirms success.

As observed on 31 December 2026, npm's public `full-saas` latest tag is `0.1.0` and its repository URL matches this project. Registry metadata did not expose a `gitHead`; do not infer which current source features were published. Confirm the exact reviewed release baseline first. No new npm version has been published during FS-02–FS-07 development.

## Read-only release proposals

[Release Please](https://github.com/googleapis/release-please-action) supports proposal-only operation with `skip-github-release: true`, but its bot-created PRs need repository write/PR permissions, may require enabling GitHub Actions PR creation, and the default token does not trigger subsequent CI automatically. For this project, retain the ordinary reviewed PR/CI workflow rather than grant a privileged bot or introduce a PAT.

Run `npm run release:proposal -- --base <reviewed-commit-sha>` in a complete Git checkout, or manually dispatch **Release proposal (review only)** from main with the same exact baseline SHA. The workflow uses contents-read permissions and produces a one-day JSON artifact. It does not create PRs, modify files, tag commits, create GitHub releases, or publish npm. The proposal classifies conventional commit headers and breaking-change footers, lists bounded subjects (not full bodies), flags unclassified changes, and recommends a stable SemVer increment only. Review incomplete classifications and choose the version explicitly. A baseline must be on the first-parent history within 200 commits and have the same committed package version as HEAD; an absent or ambiguous release baseline is not guessed.

Use the proposal to prepare a normal version/changelog PR, require current CI and owner review; publication remains separately and explicitly approved through the existing manual npm release workflow.

## Release rollback

Before publication, record the existing npm latest version and integrity, the exact approved source SHA, new version and verified artifact manifest. After publication verify registry name, version, dist.integrity and latest tag match the tested artifact; reproduce a disposable installation. If a new release is defective, stop rollout and request owner approval for a separately reviewed patch/forward fix or moving the latest dist-tag back to the previously verified existing version. Do not unpublish, delete older artifacts, silently change dist-tags, alter user projects, or imply that a registry rollback reverts installed applications.
