# Releasing MeshImmune

Every push to `main` builds the app on GitHub:

| Workflow | Output |
| --- | --- |
| **Android** | `MeshImmune.apk` (install directly) and `MeshImmune.aab` (for Google Play), under the run's artifacts |
| **iOS** | A Simulator build, plus a check that the app compiles for real iPhones |
| **CI** / **CodeQL** | Tests and security scanning |

Pushing a version tag publishes a GitHub release with the APK attached:

```bash
git tag v0.3.0 && git push origin v0.3.0
```

Before each release, raise `version` in `app.json` and `package.json`, and increase `android.versionCode` and `ios.buildNumber` by one.

## Relay server on Cloudflare (free)

The relay runs on Cloudflare Workers with one Durable Object. The free plan is enough to start (100,000 requests a day; incoming WebSocket messages count 1 for every 20), and no payment card is needed. The **Cloudflare relay** workflow checks and bundles it on every push, and deploys it once these secrets exist:

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) (an existing account works).
2. My Profile > API Tokens > Create Token > template **Edit Cloudflare Workers**. Save it as the `CLOUDFLARE_API_TOKEN` repository secret.
3. Copy the Account ID (Workers & Pages overview, right side) into the `CLOUDFLARE_ACCOUNT_ID` secret.
4. Run the **Cloudflare relay** workflow (Actions tab > Run workflow). Its summary shows the address, for example `wss://meshimmune-relay.<your-subdomain>.workers.dev/ws`.
5. Put that address in the `RELAY_URL` repository variable (below) so app builds use it.

`https://<relay>/health` shows how many people are online. Optional: `npx wrangler secret put EXPO_ACCESS_TOKEN` (in `cloudflare/`) if your Expo project requires authenticated pushes.

## Settings for production builds

In the repository's Settings > Secrets and variables > Actions > **Variables**:

| Variable | Value |
| --- | --- |
| `RELAY_URL` | Your relay, for example `wss://relay.example.org/ws`. Without it the app starts in demo mode. |
| `EAS_PROJECT_ID` | From `npx eas-cli init`. Needed for background notifications. |

## Android: one-time setup

1. Create a [Google Play developer account](https://play.google.com/console/signup) (one-time fee).
2. Create the upload key and store it in GitHub secrets: `powershell -ExecutionPolicy Bypass -File scripts/android-signing-key.ps1`. Keep a backup of the key file and password.
3. Push to `main`. The Android workflow now signs `MeshImmune.aab` with your key.
4. In Play Console, create the app, turn on Play App Signing and upload `MeshImmune.aab` to the internal testing track.
5. Fill in the store listing from `fastlane/metadata/android/` (six languages), the privacy policy URL (`docs/privacy.md` on GitHub), and the Data safety form (below).
6. Background notifications on Android need Firebase: add `google-services.json` from a Firebase project to Expo (`npx eas-cli credentials`), as described in Expo's push notification setup guide.

## iOS: one-time setup

Building signed iPhone apps needs a Mac or Expo's build service (EAS). The **Store** workflow uses EAS, so no Mac is needed.

1. Join the [Apple Developer Program](https://developer.apple.com/programs/) (yearly fee).
2. Create a free [Expo account](https://expo.dev/signup), then on any computer with Node: `npx eas-cli login`, `npx eas-cli init` (this writes the project ID) and `npx eas-cli credentials --platform ios`. EAS creates the certificates and the push key with your Apple account.
3. Create an Expo access token (expo.dev > Account settings > Access tokens) and save it as the `EXPO_TOKEN` repository secret.
4. In App Store Connect, create the app with the bundle ID `org.meshimmune.app`. Fill in the listing from `fastlane/metadata/ios/`, the privacy policy URL, and App Privacy (below).
5. Run the **Store** workflow from the Actions tab. It builds signed binaries and submits them to TestFlight and Google Play.

## Store privacy answers

Both stores ask what data the app handles. The truthful answers for MeshImmune:

| Question | Answer |
| --- | --- |
| Data collected | Approximate location; health info (symptoms, optional illness); device or other IDs (push token) |
| Linked to identity | No |
| Used for tracking | No |
| Shared with third parties | No (Expo, Firebase and APNs only deliver notifications) |
| Purpose | App functionality |
| Encrypted in transit | Yes (`wss://`) |
| Can users request deletion | Data expires on its own: reports after 24 hours, push data a week after last use, and turning background alerts off deletes it immediately |
| Ads | None |

Health apps need extra care in review. Keep the "not a medical service" sentence in the listing, and expect Apple to ask who runs the relay. If needed, explain that reports are self-declared, anonymous and shown only as early warnings.
