# Maintainer guide

Current maintainer: Ayush Raj, [@ayushcmd](https://github.com/ayushcmd), [ayush_24a12res897@iitp.ac.in](mailto:ayush_24a12res897@iitp.ac.in).

## Triage and review

- Route private vulnerabilities through [Security](../.github/SECURITY.md) and conduct concerns through the [Code of Conduct](../.github/CODE_OF_CONDUCT.md).
- Confirm reproduction, affected route/version, and data timestamps before classifying a market-data report as a calculation bug or a provider outage.
- Agree on scope for large features, new providers, dependency migrations, and data-contract changes before implementation.
- Review correctness, provenance, loading/error states, accessibility, and privacy impacts. Preserve third-party notices and reject committed secrets or private position data.
- Require appropriate checks with honest results. Documentation-only work needs link/format review; behavior changes need meaningful regression coverage and UI evidence where applicable.
- Read the final diff and PR description before merging. Maintainer capacity determines review timing.

## Release and deployment review

There is no separately maintained release line documented at present. Changes land on `main`; do not invent a release version or claim deployment from a merge alone. If publishing a tagged release, summarize user-visible changes, relevant migrations, known limitations, and the exact commit.

Follow [deployment](deployment.md) for the supported Vercel/Render topology. Backend deployment is manual. Confirm deployed SHAs, inspect smoke artifacts, and retain a known-good rollback point. Do not equate passing functional CI with a clean dependency audit or launch approval.

## Documentation upkeep

Update guides when behavior changes, keep the [documentation index](README.md) current, and keep extra community files under `.github/`. Store README media in `docs/assets/` and record capture date and context. Never publish screenshots with secrets, private positions, or confidential prompts. Retain accurate stale/unavailable states in captures.

Review India/calendar source dates using their existing maintenance guides. Recheck the [launch readiness backlog](launch-readiness.md) before public promotion. Avoid guaranteed response times, uptime promises, or claims about GitHub settings that have not been verified.
