# Security policy

MeshImmune handles approximate locations and health reports, so security problems matter to us.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.
Report them privately through GitHub instead: open the repository's **Security** tab and choose
**Report a vulnerability** (private vulnerability reporting).

Include what you found, how to reproduce it and what an attacker could do with it.
We aim to answer within 7 days and to ship a fix, or a clear plan, within 30 days.
Once a fix is out we are happy to credit you, unless you prefer to stay anonymous.

## Supported versions

Only the latest release and the `main` branch receive security fixes.

## Scope

In scope:

- the relay server (`server/`), including the WebSocket layer and push delivery
- the protocol and its validation (`src/core/`)
- the mobile app's handling of locations, reports and relay data

Out of scope: denial of service by sheer traffic volume against a relay you run yourself,
and problems in Expo, React Native or other upstream projects (report those upstream).

## What the project already does

See the "Security" section of the [README](README.md#security) for the protections in place
and the settings an operator should know about.
