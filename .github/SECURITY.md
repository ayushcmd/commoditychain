# Security policy

## Report a vulnerability privately

Email **[ayush_24a12res897@iitp.ac.in](mailto:ayush_24a12res897@iitp.ac.in)** with the subject `CommodityChain security report`.

Do not disclose exploit details, credentials, or private user data in public issues or pull requests. Email is the documented reporting channel; this policy does not assume GitHub private vulnerability reporting is enabled.

Include, when available:

- The affected route, component, dependency, and commit or deployment URL.
- A description of the impact and prerequisites.
- Minimal reproduction steps or a safe proof of concept.
- Redacted logs or screenshots and a suggested mitigation.
- A reply address and your preferred attribution, or a request to remain anonymous.

If a secret is exposed, notify the owner promptly and avoid copying the secret into additional reports. The owner should revoke or rotate it through the relevant provider.

## Scope and maintenance

Security fixes are considered for the current `main` branch. There are no separately maintained release lines or guaranteed response/resolution times. The maintainer will assess reports, coordinate a fix where practical, and discuss disclosure with the reporter. There is no paid bug bounty program.

CommodityChain is a public beta. The [launch readiness review](../docs/launch-readiness.md) records outstanding framework/dependency remediation and operational checks. This policy does not certify the application or its dependencies as secure. Functional CI and dependency audits serve different purposes.

Report issues involving project code, API behavior, frontend rendering, report exports, dependency risks, or accidental secret exposure. Third-party provider and hosting vulnerabilities should also go to the affected vendor through its own reporting channel.

## Responsible investigation

Use a local instance and test data where possible. Do not access another person's data, disrupt a hosted service, exhaust provider quotas, send bulk requests, or test third-party systems without their authorization. Stop if testing exposes private information and share only the minimum redacted evidence privately. This policy does not grant authorization to test systems operated by others.

## Operating a deployment

Keep provider keys server-side, use exact allowed origins, review dependency audits, and follow the [deployment guide](../docs/deployment.md). Browser-local portfolio/alert data is not encrypted account storage. Avoid confidential AI prompts and review reports before sharing. Public endpoints do not have user-account authentication; CORS is not authentication. See the launch review for operational limits.
