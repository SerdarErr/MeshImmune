import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/**
 * A deliberately tiny RFC 6455 WebSocket server: text frames, ping/pong and
 * close. Keeps the relay free of dependencies so anyone can run it with plain
 * Node.
 *
 * Defensive by default: frames over MAX_FRAME, fragmented or binary messages,
 * reserved bits, unmasked client frames and oversized control frames close the
 * connection. Dead peers are dropped by a heartbeat, and a peer that stops
 * reading is cut off before its unsent data piles up in memory.
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 4 * 1024;
const MAX_BUFFERED_IN = 64 * 1024;
const MAX_BUFFERED_OUT = 512 * 1024;
const HEARTBEAT_MS = 30_000;

export interface Socket {
  send(text: string): void;
  close(code?: number): void;
  onMessage: (text: string) => void;
  onClose: () => void;
  ip: string;
}

export interface UpgradeOptions {
  /**
   * How many reverse proxies in front of the relay may set X-Forwarded-For.
   * 0 (the default) ignores the header, so clients cannot fake their IP to
   * dodge per-IP limits. Set it only when a proxy you control adds the header.
   */
  trustProxyHops?: number;
}

/** The client IP, trusting X-Forwarded-For only for the given number of proxy hops. */
export function clientIp(req: IncomingMessage, trustProxyHops = 0): string {
  const direct = req.socket.remoteAddress ?? 'unknown';
  const header = req.headers['x-forwarded-for'];
  if (trustProxyHops <= 0 || typeof header !== 'string') return direct;
  const chain = header.split(',').map((s) => s.trim()).filter(Boolean);
  // Each trusted proxy appends the address it saw; the client is that many entries from the end.
  const candidate = chain[chain.length - trustProxyHops];
  return candidate && /^[0-9a-fA-F:.]{2,45}$/.test(candidate) ? candidate : direct;
}

export function acceptUpgrade(req: IncomingMessage, raw: Duplex, options: UpgradeOptions = {}): Socket | null {
  const key = req.headers['sec-websocket-key'];
  if (
    req.method !== 'GET' ||
    req.headers.upgrade?.toLowerCase() !== 'websocket' ||
    req.headers['sec-websocket-version'] !== '13' ||
    typeof key !== 'string' ||
    !/^[A-Za-z0-9+/]{22}==$/.test(key)
  ) {
    raw.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  const accept = createHash('sha1').update(key + GUID).digest('base64');
  raw.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );

  const ip = clientIp(req, options.trustProxyHops);
  let buffer: Buffer = Buffer.alloc(0);
  let closed = false;
  let alive = true;

  const write = (data: Buffer) => {
    if (closed) return;
    // A client that never reads would make us hold everything we send it.
    if ((raw as Duplex & { writableLength: number }).writableLength > MAX_BUFFERED_OUT) return kill();
    raw.write(data);
  };

  const sock: Socket = {
    ip,
    onMessage: () => undefined,
    onClose: () => undefined,
    send(text) {
      write(frame(0x1, Buffer.from(text, 'utf8')));
    },
    close(code = 1000) {
      if (closed) return;
      const body = Buffer.alloc(2);
      body.writeUInt16BE(code);
      raw.write(frame(0x8, body));
      raw.end();
      finish();
    },
  };

  const heartbeat = setInterval(() => {
    if (!alive) return kill();
    alive = false;
    write(frame(0x9, Buffer.alloc(0)));
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  const finish = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    sock.onClose();
  };
  const kill = () => {
    raw.destroy();
    finish();
  };

  raw.on('data', (chunk: Buffer) => {
    if (closed) return;
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    if (buffer.length > MAX_BUFFERED_IN) return sock.close(1009);
    for (;;) {
      const parsed = parseFrame(buffer);
      if (parsed === 'incomplete') return;
      if (parsed === 'invalid') return sock.close(1002);
      if (parsed === 'too_big') return sock.close(1009);
      buffer = buffer.subarray(parsed.used);
      alive = true;
      switch (parsed.opcode) {
        case 0x1:
          sock.onMessage(parsed.payload.toString('utf8'));
          break;
        case 0x8:
          return sock.close();
        case 0x9:
          write(frame(0xa, parsed.payload));
          break;
        case 0xa:
          break;
        default:
          // Binary, continuation and reserved opcodes are not part of the protocol.
          return sock.close(1003);
      }
      if (closed) return;
    }
  });
  raw.on('close', finish);
  raw.on('error', finish);
  return sock;
}

function frame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  const head = Buffer.alloc(len < 126 ? 2 : len < 65536 ? 4 : 10);
  head[0] = 0x80 | opcode;
  if (len < 126) head[1] = len;
  else if (len < 65536) {
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  } else {
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}

type Parsed = { opcode: number; payload: Buffer; used: number } | 'incomplete' | 'invalid' | 'too_big';

export function parseFrame(buf: Buffer): Parsed {
  if (buf.length < 2) return 'incomplete';
  const fin = (buf[0] & 0x80) !== 0;
  const rsv = buf[0] & 0x70;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let offset = 2;
  // Clients must mask, extensions are not negotiated, and fragmentation is not supported.
  if (!fin || !masked || rsv !== 0) return 'invalid';
  if (opcode >= 0x8 && len > 125) return 'invalid';
  if (len === 126) {
    if (buf.length < 4) return 'incomplete';
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    return 'too_big';
  }
  if (len > MAX_FRAME) return 'too_big';
  if (buf.length < offset + 4 + len) return 'incomplete';
  const mask = buf.subarray(offset, offset + 4);
  const payload = Buffer.alloc(len);
  for (let i = 0; i < len; i++) payload[i] = buf[offset + 4 + i] ^ mask[i & 3];
  return { opcode, payload, used: offset + 4 + len };
}
