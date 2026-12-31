#!/usr/bin/env bash
# Free standalone scanner for public and private repositories; no license secret.
set -euo pipefail
repo=$(git -C "${1:-.}" rev-parse --show-toplevel)
if [[ $(uname -s) != Linux || $(uname -m) != x86_64 ]]; then
  echo "The pinned scanner gate runs on Linux x64." >&2
  exit 1
fi
if [[ $(git -C "$repo" rev-parse --is-shallow-repository) != false ]]; then
  echo "A full Git history is required for secret scanning." >&2
  exit 1
fi
# Do not allow an unreviewed repository configuration or ignore file to silently
# override the bundled baseline. A future exception needs a reviewed policy.
if [[ -e "$repo/.gitleaks.toml" || -e "$repo/.gitleaksignore" ]]; then
  echo "Secret scanner policy override requires explicit review." >&2
  exit 1
fi
unset GITLEAKS_CONFIG GITLEAKS_CONFIG_TOML
git -C "$repo" fsck --connectivity-only --no-dangling >/dev/null
# Fail closed on unreadable Git history independently of scanner subprocesses.
git -C "$repo" log --patch --no-ext-diff --full-history HEAD >/dev/null
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
archive="$temp/gitleaks.tar.gz"
curl --fail --silent --show-error --location --retry 3 --proto '=https' --tlsv1.2 \
  --max-time 120 --output "$archive" https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz
# Release asset digest from the official GitHub release API, pinned independently.
printf '%s  %s\n' '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb' "$archive" | sha256sum -c -
tar -xzf "$archive" -C "$temp" gitleaks
touch "$temp/empty-ignore"
"$temp/gitleaks" version
# Prove the scanner detects a synthetic, randomly generated token-shaped value
# and redacts it before scanning any real repository. The probe is not a credential.
probe="ghp_$(node -e 'process.stdout.write(require("crypto").randomBytes(27).toString("base64url").replace(/[-_]/g,"A"))')"
if printf 'const token = "%s";\n' "$probe" | "$temp/gitleaks" stdin --redact=100 --no-banner --ignore-gitleaks-allow --gitleaks-ignore-path "$temp/empty-ignore" >"$temp/probe.log" 2>&1; then
  echo "Synthetic secret detection failed." >&2
  exit 1
else
  probe_status=$?
fi
if [[ "$probe_status" != 1 ]] || ! grep -q 'leaks found: 1' "$temp/probe.log" || grep -Fq "$probe" "$temp/probe.log"; then
  echo "Synthetic scanner detection/redaction proof failed." >&2
  exit 1
fi
unset probe
echo "Synthetic scanner detection and full redaction verified."
# Scan all history reachable from the exact checked-out commit and its complete
# tracked snapshot. Redact all matching material, never upload findings.
cd "$temp"
"$temp/gitleaks" git --redact=100 --no-banner --ignore-gitleaks-allow --gitleaks-ignore-path "$temp/empty-ignore" --log-opts=HEAD "$repo"
mkdir "$temp/snapshot"
git -C "$repo" archive HEAD | tar -x -C "$temp/snapshot"
"$temp/gitleaks" dir --redact=100 --no-banner --ignore-gitleaks-allow --gitleaks-ignore-path "$temp/empty-ignore" "$temp/snapshot"
