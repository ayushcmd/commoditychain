# Contributing to CommodityChain

Thank you for helping improve CommodityChain. Bug reports, clearer documentation, accessibility improvements, data-quality fixes, tests, and focused code contributions are welcome.

Read the [Code of Conduct](CODE_OF_CONDUCT.md), [project overview](../README.md), and [launch readiness notes](../docs/launch-readiness.md) before starting. Send suspected vulnerabilities privately using the [security policy](SECURITY.md).

## Choose a contribution

Search [existing issues](https://github.com/ayushcmd/commoditychain/issues) and pull requests first. For a large feature, dependency migration, provider change, or architecture change, open an issue to agree on the scope before implementation. Small documentation corrections can go directly to a pull request.

Useful starting points include reproducible bugs, setup instructions, accessibility, missing error states, and tests for stale or unavailable data. Do not assume an issue is assigned to you; leave a short comment describing your intended approach.

## Set up locally

Follow [getting started](../docs/getting-started.md). Fork the repository, clone your fork, and create a focused branch from current `main`:

```bash
git remote add upstream https://github.com/ayushcmd/commoditychain.git
git fetch upstream
git switch -c fix/describe-the-change upstream/main
```

Choose a descriptive branch name such as `docs/setup-guide` or `feat/export-filter`. Keep unrelated cleanup out of the change.

## Implementation expectations

- Follow the surrounding TypeScript, React, and Python conventions. Prefer readable functions and explicit data contracts.
- Keep provider identifiers, units, currencies, observation times, and availability labels accurate. Never replace missing market prices with invented values or silently substitute spot prices for futures.
- Preserve coverage and sample-count information in analytics. Use deterministic fixtures for regression checks rather than requiring live provider access.
- Include loading, error, stale, and unavailable states when changing a data feature. Check keyboard access and narrow layouts for interface changes.
- Keep secrets out of source, issue bodies, logs, screenshots, and fixtures. Put local credentials in ignored environment files.
- Update relevant guides and API/data contracts with behavior changes. Put additional documentation in `docs/` and community policies in `.github/`.
- Do not add dependencies or regenerate lockfiles without a reason. Keep `frontend/package.json` and `frontend/package-lock.json` consistent.

## Validate your change

From `backend/`:

```bash
python -m compileall -q models routers services scripts tests
python -m unittest discover -s tests -v
```

From `frontend/`:

```bash
npm ci
npm run test:realtime
npm run type-check
npm run build
```

Run checks appropriate to the affected area. Documentation-only changes should verify relative links, commands, formatting, and image paths; application tests are not required merely for prose. For UI changes, provide screenshots and describe keyboard/mobile checks. Explain any skipped or failed checks and distinguish existing failures from regressions.

## Open a pull request

1. Use a specific title describing the resulting behavior.
2. Explain the problem, the change, and how you verified it using the [PR template](PULL_REQUEST_TEMPLATE.md).
3. Link related issues; use closing keywords only when the change fully resolves them.
4. Include screenshots for visual changes and note deployment/configuration impacts.
5. Respond to review and keep the PR focused. The maintainer decides when to merge; no review deadline is guaranteed.

## Contribution license and credit

Submit only work you have permission to contribute. Contributions intended for inclusion are provided under the repository's [MIT License](../LICENSE). Preserve third-party attribution and identify any material with separate terms. AI-assisted changes are welcome when you review their accuracy, provenance, and behavior and can explain the result.

Maintainer: [@ayushcmd](https://github.com/ayushcmd). For private matters, email [ayush_24a12res897@iitp.ac.in](mailto:ayush_24a12res897@iitp.ac.in).
