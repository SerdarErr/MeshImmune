# MeshImmune privacy policy

Last updated: 6 December 2026

MeshImmune warns people nearby when someone reports symptoms of an infectious illness. It is built so that it does not need to know who you are or exactly where you are.

## What the app does not collect

- No account, name, email address or phone number.
- No contacts, photos, microphone or camera.
- No advertising identifiers, analytics or tracking. MeshImmune contains no ads and no third-party analytics.
- Your exact location never leaves your phone.

## What is sent, and why

| Data | Why | Where it goes | How long it is kept |
| --- | --- | --- | --- |
| Approximate location, rounded on your phone to a grid of about 200 m | To show who is near you and to deliver alerts within your chosen radius | The MeshImmune relay server | In memory while the app is open. With background alerts on, until a week after you last opened the app |
| A random ID, created again every time the app starts | To tell connections apart | The relay. Other people only see the first 6 characters | In memory while the app is open |
| Symptoms and, if you choose, the illness you have | To warn people nearby | The relay, then phones within the radius | 24 hours, then deleted |
| Push notification address and language | To send alerts while the app is closed (optional) | The relay and Expo's push service, which forwards to Google Firebase or Apple Push Notification service | Until a week after you last opened the app, or until you turn background alerts off |
| Your IP address | To limit abuse (for example, how many reports one network can send) | The relay | In memory only, never written to disk |

Reports are anonymous: they carry no name and no identifier that lasts beyond the app session. The relay keeps everything in memory and writes nothing to disk. When it restarts, everything is gone.

## Map

The map is loaded from OpenFreeMap (tiles.openfreemap.org). Like any website, it sees your IP address and which map area is requested. See https://openfreemap.org for its policy.

## On your phone

The app stores your settings (language, radius, relay address, whether background alerts are on) on your phone. Device backups are disabled for this data. Uninstalling the app deletes it.

## Your choices

- You can deny location access. The app then cannot show nearby alerts.
- You can turn background alerts off in Settings. This deletes your push address from the relay.
- You can send an all-clear at any time, which removes your report from other people's maps.
- Because the app does not know who you are, there is no personal profile to request or delete. Everything expires on its own as described above.

## Health information

MeshImmune is an early-warning tool, not a medical service. It does not diagnose anything. Reports are made by users and are not verified. Always follow the advice of health professionals.

## Children

MeshImmune is not directed at children under 13.

## Self-hosted relays

Anyone can run their own MeshImmune relay. If you point the app at a relay run by someone else, that operator's practices apply to the data listed above.

## Changes and contact

Changes to this policy are published in this file, with the date at the top. Questions and privacy concerns: open an issue at https://github.com/SerdarErr/MeshImmune/issues, or report security problems privately as described in [SECURITY.md](../SECURITY.md).
