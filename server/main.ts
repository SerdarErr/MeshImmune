import { startServer } from './index.ts';
import { ExpoPusher } from './push.ts';
import { Relay } from './relay.ts';

const port = Number(process.env.PORT ?? 8080);
// Background alerts go through Expo's push service. Set PUSH=off to disable them,
// and EXPO_ACCESS_TOKEN if your Expo project requires authenticated pushes.
const pusher = process.env.PUSH === 'off' ? null : new ExpoPusher(process.env.EXPO_ACCESS_TOKEN);
// Behind a reverse proxy (Caddy, nginx, a cloud load balancer), set TRUST_PROXY_HOPS=1 so
// per-IP limits see real clients. Leave it unset when clients connect directly.
const trustProxyHops = Math.max(0, Number(process.env.TRUST_PROXY_HOPS ?? 0) || 0);
startServer(port, new Relay({ pusher }), { trustProxyHops }).then(() =>
  console.log(`MeshImmune relay listening on :${port} (background alerts ${pusher ? 'on' : 'off'})`),
);
