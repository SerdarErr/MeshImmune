# MeshImmune

**An open-source early-warning network for outbreaks.** When someone shares their symptoms, everyone around them gets an alert within seconds, along with advice that fits how close they were and how serious it looks. No accounts, no names, no exact locations.

> MeshImmune does not diagnose anyone. In an emergency, call your local emergency number.

## What it does

- **Report in two taps.** If you know what you have, pick it from a searchable dropdown of 19 common contagious diseases (COVID-19, flu, norovirus, measles, chickenpox, TB and more) and its typical symptoms are filled in. Otherwise, just pick symptoms. The app estimates severity as you go.
- **Advice that fits the disease.** Alerts tell people how it spreads (air, coughs and sneezes, touch, or food and water) and whether a vaccine exists.
- **Get warned nearby, even with the app closed.** Everyone within the area they chose (1, 3, 10 or 25 km) gets a notification and a vibration, rated low, medium or high risk. Phones that are not connected get a push notification in their own language.
- **See your area on a map.** People around you appear as dots. Anyone who reported symptoms in the last 24 hours shows in the colour of their risk, and your area is drawn as a ring around you.
- **Live "immune field".** The home screen shows your surroundings as a living cell. Its membrane breathes, takes on the colour of your current risk, and ripples once when a new alert arrives.
- **Six languages**, chosen on first launch: English, Türkçe, Español, Deutsch, Français, Português.
- **Demo mode** simulates a busy neighbourhood, so you can try everything without a server.

## How it works

```
 phone A ──report──►  relay server  ──alert──►  every phone within its own radius of A
   ▲                    (memory only)                          │
   └──────────── nearby members (blurred), refreshed every 10 s ◄┘
```

1. The app connects to a **relay** over a WebSocket and sends a random ID, a blurred position and the radius you chose.
2. When you report, the relay forwards the alert to every connected person whose radius covers you, and keeps it for 24 hours for people who connect later.
3. Each phone scores its own risk from **severity**, **distance** and **age** of the report, then shows tailored advice.

## Privacy by design

| What | How |
|---|---|
| Identity | No account, name or phone number. A random ID is generated on every app start. |
| Location | Snapped to a ~200 m grid on the phone **and** again on the server. Your exact location never leaves your device. |
| Other people's IDs | Only a 6-character prefix is shared, and it changes every session. |
| Storage | The relay keeps everything in memory. Restart it and it forgets. Reports expire after 24 hours. |
| Background alerts | Optional and on by default. The relay keeps a push address, your blurred position and your language in memory, for at most a week after you last opened the app. Turning it off deletes them. At most one push per phone every 10 minutes, medium or high risk only. |
| Abuse | One report per person per 30 minutes, at most 4 per IP. All input is strictly validated. |

## Run the app

Requirements: Node 22.18+ (24 recommended), and Android Studio or Xcode for a development build. The app uses native modules (maps, location), so it runs in a development build, not in Expo Go.

```bash
npm install
npx expo prebuild
npx expo run:android      # or: npx expo run:ios
```

The app starts in **demo mode**. To use a real relay, either set it at build time:

```bash
cp .env.example .env      # then edit EXPO_PUBLIC_RELAY_URL
```

or enter the address in **Settings → Connection** inside the app.

### Background alerts

Alerts reach a closed app through [Expo push notifications](https://docs.expo.dev/push-notifications/overview/), which use Firebase on Android and APNs on iOS. To turn them on in your build:

1. Run `npx eas init` and put the project id in `.env` as `EXPO_PUBLIC_EAS_PROJECT_ID`.
2. Add your Firebase credentials (Android) and APNs key (iOS) with `npx eas credentials`.
3. Build with `npx eas build` or `npx expo run:android`.

Without a project id the app still works, and alerts arrive while it is open.

## Run the relay

The relay is plain Node with **zero dependencies**: no `npm install` needed.

```bash
node server/main.ts            # listens on :8080
PORT=3000 node server/main.ts
```

- `ws://<host>/ws`: the MeshImmune protocol
- `GET /health`: `{"ok":true,"online":N,"alerts":N,"push":N}`
- Background alerts are sent through Expo's push service. Set `PUSH=off` to disable them, and `EXPO_ACCESS_TOKEN` if your Expo project requires authenticated pushes.

On Cloudflare Workers (free plan, no server to manage): see `cloudflare/` and the setup in [docs/RELEASING.md](docs/RELEASING.md#relay-server-on-cloudflare-free). It runs the same relay code and limits.

With Docker:

```bash
docker build -f server/Dockerfile -t meshimmune-relay .
docker run -d -p 8080:8080 --read-only --cap-drop ALL --security-opt no-new-privileges   --memory 512m --pids-limit 100 meshimmune-relay
```

In production, put it behind TLS (Caddy, nginx, or any host that terminates HTTPS) and point the app at `wss://your-host/ws`. The app refuses unencrypted `ws://` addresses except for local test relays. If a reverse proxy sits in front of the relay, set `TRUST_PROXY_HOPS=1` (one proxy) so per-IP limits use the real client address. Leave it at `0` otherwise, or clients could fake their IP through `X-Forwarded-For`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | Port to listen on |
| `TRUST_PROXY_HOPS` | `0` | Reverse proxies you run in front of the relay |
| `PUSH` | on | `off` disables background push notifications |
| `EXPO_ACCESS_TOKEN` | none | Needed only if your Expo project requires authenticated pushes |

## Security

MeshImmune handles approximate locations and health reports, so the relay and the app treat every input as hostile.

**Relay**

- Limits: 20,000 connections in total, 30 per IP, 40 messages per 10 seconds per connection, a 15-second deadline to say hello, 4 KB per message.
- WebSocket layer: unmasked, fragmented, binary and oversized frames close the connection. Dead peers are dropped by a heartbeat, and a peer that stops reading is cut off before its unsent data fills memory.
- Every client message is strictly validated: types, ranges, ids, symptom bits, disease keys and push tokens.
- Each connection gets one hello, and a live id cannot be taken over by another connection.
- Position updates are throttled. Repeated teleporting is ignored, so nobody can hop around the map to collect who is where.
- Report limits apply per person, per IP and per 200 m area. Alert and push-subscription stores have hard caps.
- `X-Forwarded-For` is ignored unless `TRUST_PROXY_HOPS` is set.
- HTTP responses send `nosniff`, `DENY` framing, `no-referrer` and a `default-src 'none'` CSP. Only `GET`/`HEAD` are accepted, and slow requests time out.
- Push calls to Expo time out after 10 seconds.
- Nothing is written to disk. Exact positions never leave the phone.

**App**

- Relay messages are validated as strictly as client messages, so a malicious relay cannot push oversized lists, future-dated or fake alerts, or arbitrary text into the UI.
- Relay addresses must use `wss://`. Plain `ws://` works only for localhost and private network addresses.
- Android backups are disabled, so the device id and settings are not copied off the phone.

**Project**

- CI runs the tests on every push and pull request. CodeQL scans the code weekly. Dependabot keeps npm packages, GitHub Actions and the Docker base image up to date.
- Workflows run with read-only tokens, and actions are pinned to commit SHAs.

Found a vulnerability? Please report it privately, as described in [SECURITY.md](SECURITY.md).

## Protocol

JSON messages over a WebSocket, defined and validated in [`src/core/protocol.ts`](src/core/protocol.ts) and shared by the app and the relay.

| Direction | Message | Purpose |
|---|---|---|
| app → relay | `hello { v, id, pos, radiusKm }` | Join with a random ID and blurred position |
| app → relay | `pos { pos, radiusKm }` | Moved or changed area |
| app → relay | `report { kind: "alert" \| "clear", symptoms, disease? }` | Share symptoms (bitmask), optionally a disease key, or recovery |
| app → relay | `push { token \| null, lang }` | Get alerts while the app is closed, or stop |
| relay → app | `welcome { serverTime }` | Connected |
| relay → app | `nearby { members[] }` | Blurred positions of people in your area |
| relay → app | `alert { alert }` | A report inside your area |
| relay → app | `error { code }` | `bad_message`, `rate_limited`, `not_ready` |

## Project structure

```
App.tsx                     fonts, onboarding gate, tab shell
src/core/                   platform-independent logic, shared with the server
  protocol.ts               messages, symptoms, diseases, severity, validation
  geo.ts                    distance, 200 m grid blurring, circle geometry
  risk.ts                   risk level and advice from severity, distance, age
src/net/                    RelayClient (WebSocket, auto-reconnect) and DemoNetwork
src/state/AppContext.tsx    settings, location, network, alerts, notifications
src/i18n/                   en, tr, es, de, fr, pt
src/ui/                     ImmuneField, TabBar, Button, AlertRow, icons
src/screens/                Onboarding, Home, Map, Report, Alerts, Settings
server/                     relay: logic (relay.ts), push delivery (push.ts), tiny WebSocket layer (ws.ts), HTTP entry
tests/                      core, relay (including a real WebSocket round trip), translations
```

## Design

The visual language borrows from **H&E histology staining**: hematoxylin violet `#4330A3` for the brand, eosin pink `#E0437C` for danger, amber `#D98A12` for caution and cell green `#24936F` for all-clear, on cool slide-glass grey `#F2F1F6`. Type is set in Bricolage Grotesque (display) and Instrument Sans (text). Motion is limited to the breathing immune field and feedback on what you touch, and it respects the system's reduce-motion setting.

Maps use [MapLibre](https://maplibre.org/) with free [OpenFreeMap](https://openfreemap.org/) tiles (OpenStreetMap data), so no API key is needed.

## Tests

```bash
npm test
```

27 tests cover severity and validation, diseases and their advice, geo blurring, risk scoring, radius-based delivery, rate limits, 24-hour expiry, background push delivery (language, radius, cooldown, expiry, dead tokens), a real WebSocket round trip against the relay, security limits (connection caps, flooding, malformed frames, spoofed IPs, id hijacking, teleporting, hostile relay messages, unsafe relay addresses), and the completeness of all six translations.

## Known limitations

- The relay is a single process with in-memory state. Running several instances needs a shared store (for example Redis pub/sub).
- While the app is closed, the relay uses the position from the last time it was open. Moving far away without opening the app means alerts are matched to the old area.
- Push subscriptions live in memory like everything else. If the relay restarts, each phone resubscribes the next time it opens the app.
- Reports are self-declared. A signed "verified by a health provider" report is planned.
- The disease list covers infections that pass between people. Mosquito-borne diseases such as dengue or malaria are not included yet.
- People in the same 200 m cell appear at the same point on the map. This is intentional.

## Roadmap

- [x] Background alerts via push notifications
- [ ] Health-provider-signed verified reports (Ed25519)
- [ ] Horizontal scaling for the relay
- [ ] More languages (contributions welcome)

## Contributing

Pull requests are welcome. Run `npm test` before opening one. To add a language, copy `src/i18n/en.ts`, translate it, register it in `src/i18n/index.ts`, and the i18n test will check that nothing is missing.

## License

[MIT](LICENSE)
