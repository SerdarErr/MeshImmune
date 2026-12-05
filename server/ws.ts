import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/**
 * A deliberately tiny RFC 6455 WebSocket server: text frames, ping/pong and
 * close. Keeps the relay free of dependencies so anyone can run it with plain
 * Node. Frames larger than MAX_FRAME and fragmented messages are rejected.
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 16 * 1024;

export interface Socket {
  send(text: string): void;
  close(code?: number): void;
  onMessage: (text: string) => void;
  onClose: () => void;
  ip: string;
}

export function acceptUpgrade(req: IncomingMessage, raw: Duplex): Socket | null {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string') {
    raw.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return null;
  }
  const accept = createHash('sha1').update(key + GUID).digest('base64');
  raw.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );

  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress) ?? 'unknown';
  let buffer = Buffer.alloc(0);
  let closed = false;

  const sock: Socket = {
    ip,
    onMessage: () => undefined,
    onClose: () => undefined,
    send(text) {
      if (!closed) raw.write(frame(0x1, Buffer.from(text, 'utf8')));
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

  const finish = () => {
    if (closed) return;
    closed = true;
    sock.onClose();
  };

  raw.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const parsed = parseFrame(buffer);
      if (parsed === 'incomplete') return;
      if (parsed === 'invalid') return sock.close(1002);
      buffer = buffer.subarray(parsed.used);
      if (parsed.opcode === 0x1) sock.onMessage(parsed.payload.toString('utf8'));
      else if (parsed.opcode === 0x8) return sock.close();
      else if (parsed.opcode === 0x9) raw.write(frame(0xa, parsed.payload));
    }
  });
  raw.on('close', finish);
  raw.on('error', finish);
  return sock;
}

function frame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  const head = len < 126 ? Buffer.alloc(2) : Buffer.alloc(4);
  head[0] = 0x80 | opcode;
  if (len < 126) head[1] = len;
  else {
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  }
  return Buffer.concat([head, payload]);
}

type Parsed = { opcode: number; payload: Buffer; used: number } | 'incomplete' | 'invalid';

function parseFrame(buf: Buffer): Parsed {
  if (buf.length < 2) return 'incomplete';
  const fin = (buf[0] & 0x80) !== 0;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let offset = 2;
  if (!fin || !masked) return 'invalid'; // clients must mask; no fragmentation
  if (len === 126) {
    if (buf.length < 4) return 'incomplete';
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    return 'invalid';
  }
  if (len > MAX_FRAME) return 'invalid';
  if (buf.length < offset + 4 + len) return 'incomplete';
  const mask = buf.subarray(offset, offset + 4);
  const payload = Buffer.alloc(len);
  for (let i = 0; i < len; i++) payload[i] = buf[offset + 4 + i] ^ mask[i & 3];
  return { opcode, payload, used: offset + 4 + len };
}
