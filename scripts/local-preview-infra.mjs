import fs from 'fs';
import path from 'path';
import net from 'net';
import { fileURLToPath } from 'url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function encodeBulkString(val) {
  if (val === null || val === undefined) return Buffer.from('$-1\r\n');
  const buf = Buffer.from(String(val), 'utf8');
  return Buffer.concat([Buffer.from(`$${buf.length}\r\n`), buf, Buffer.from('\r\n')]);
}

function encodeArray(items) {
  const parts = [Buffer.from(`*${items.length}\r\n`)];
  for (const item of items) {
    if (Array.isArray(item)) parts.push(encodeArray(item));
    else if (typeof item === 'number') parts.push(Buffer.from(`:${item}\r\n`));
    else parts.push(encodeBulkString(item));
  }
  return Buffer.concat(parts);
}

class RespParser {
  constructor() {
    this.buffer = Buffer.alloc(0);
  }

  feed(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const commands = [];
    while (this.buffer.length > 0) {
      const parsed = this.tryParse();
      if (!parsed) break;
      commands.push(parsed.value);
      this.buffer = this.buffer.subarray(parsed.offset);
    }
    return commands;
  }

  tryParse() {
    if (this.buffer.length === 0) return null;
    const prefix = String.fromCharCode(this.buffer[0]);
    if (prefix === '*') {
      const lineEnd = this.buffer.indexOf('\r\n');
      if (lineEnd === -1) return null;
      const count = parseInt(this.buffer.subarray(1, lineEnd).toString('utf8'), 10);
      let offset = lineEnd + 2;
      const arr = [];
      for (let i = 0; i < count; i++) {
        if (offset >= this.buffer.length) return null;
        if (String.fromCharCode(this.buffer[offset]) !== '$') return null;
        const lenEnd = this.buffer.indexOf('\r\n', offset);
        if (lenEnd === -1) return null;
        const len = parseInt(this.buffer.subarray(offset + 1, lenEnd).toString('utf8'), 10);
        const start = lenEnd + 2;
        if (len < 0) {
          arr.push(null);
          offset = start;
        } else {
          if (start + len + 2 > this.buffer.length) return null;
          arr.push(this.buffer.subarray(start, start + len).toString('utf8'));
          offset = start + len + 2;
        }
      }
      return { value: arr, offset };
    }

    const lineEnd = this.buffer.indexOf('\r\n');
    if (lineEnd === -1) return null;
    const line = this.buffer.subarray(0, lineEnd).toString('utf8').trim();
    return { value: line ? line.split(/\s+/) : [], offset: lineEnd + 2 };
  }
}

export async function startRedisDevServer(port = 6379) {
  const kv = new Map(); // key -> { value, expiresAt }
  const zsets = new Map(); // key -> Map(member -> score)
  const sets = new Map(); // key -> Set(member)
  const channels = new Map(); // channel -> Set(socket)

  const isExpired = (key) => {
    const item = kv.get(key);
    if (!item) return true;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      kv.delete(key);
      return true;
    }
    return false;
  };

  const server = net.createServer((socket) => {
    const parser = new RespParser();
    const subscribedChannels = new Set();
    const safeWrite = (data) => {
      if (!socket.destroyed && !socket.writableEnded && socket.writable) {
        socket.write(data);
      }
    };

    socket.on('error', () => {});

    socket.on('data', (chunk) => {
      for (const args of parser.feed(chunk)) {
        if (!args || args.length === 0) continue;
        const cmd = String(args[0]).toUpperCase();

        if (cmd === 'PING') {
          safeWrite(subscribedChannels.size > 0 ? encodeArray(['pong', args[1] || '']) : '+PONG\r\n');
        } else if (cmd === 'QUIT') {
          if (!socket.writableEnded) socket.end('+OK\r\n');
          return;
        } else if (cmd === 'CLIENT' || cmd === 'SELECT' || cmd === 'AUTH') {
          safeWrite('+OK\r\n');
        } else if (cmd === 'HELLO') {
          safeWrite(encodeArray(['server', 'redis', 'proto', 2]));
        } else if (cmd === 'INFO') {
          safeWrite(encodeBulkString('# Server\r\nredis_version:7.2.0-dev\r\n'));
        } else if (cmd === 'GET') {
          const key = args[1];
          safeWrite(isExpired(key) ? encodeBulkString(null) : encodeBulkString(kv.get(key).value));
        } else if (cmd === 'SET') {
          const key = args[1];
          const val = args[2];
          let exMs = null;
          let nx = false;
          for (let i = 3; i < args.length; i++) {
            const flag = String(args[i]).toUpperCase();
            if (flag === 'EX') exMs = Number(args[++i]) * 1000;
            else if (flag === 'PX') exMs = Number(args[++i]);
            else if (flag === 'NX') nx = true;
          }
          if (nx && !isExpired(key)) {
            safeWrite(encodeBulkString(null));
          } else {
            kv.set(key, { value: val, expiresAt: exMs ? Date.now() + exMs : null });
            safeWrite('+OK\r\n');
          }
        } else if (cmd === 'DEL') {
          let removed = 0;
          for (const key of args.slice(1)) {
            if (kv.delete(key)) removed++;
            if (zsets.delete(key)) removed++;
            if (sets.delete(key)) removed++;
          }
          safeWrite(`:${removed}\r\n`);
        } else if (cmd === 'ZADD') {
          const key = args[1];
          if (!zsets.has(key)) zsets.set(key, new Map());
          const map = zsets.get(key);
          let added = 0;
          for (let i = 2; i < args.length; i += 2) {
            const score = Number(args[i]);
            const member = args[i + 1];
            if (!map.has(member)) added++;
            map.set(member, score);
          }
          safeWrite(`:${added}\r\n`);
        } else if (cmd === 'ZREM') {
          const map = zsets.get(args[1]);
          let removed = 0;
          if (map) {
            for (const member of args.slice(2)) {
              if (map.delete(member)) removed++;
            }
          }
          safeWrite(`:${removed}\r\n`);
        } else if (cmd === 'ZRANGE') {
          const map = zsets.get(args[1]);
          if (!map) {
            safeWrite(encodeArray([]));
          } else {
            const sorted = [...map.entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
            const start = parseInt(args[2], 10);
            const stop = parseInt(args[3], 10);
            const end = stop < 0 ? sorted.length + stop + 1 : stop + 1;
            safeWrite(encodeArray(sorted.slice(Math.max(0, start), end)));
          }
        } else if (cmd === 'ZCARD') {
          const map = zsets.get(args[1]);
          safeWrite(`:${map ? map.size : 0}\r\n`);
        } else if (cmd === 'SADD') {
          const key = args[1];
          if (!sets.has(key)) sets.set(key, new Set());
          const s = sets.get(key);
          let added = 0;
          for (const m of args.slice(2)) {
            if (!s.has(m)) {
              s.add(m);
              added++;
            }
          }
          safeWrite(`:${added}\r\n`);
        } else if (cmd === 'SREM') {
          const s = sets.get(args[1]);
          let removed = 0;
          if (s) {
            for (const m of args.slice(2)) {
              if (s.delete(m)) removed++;
            }
          }
          safeWrite(`:${removed}\r\n`);
        } else if (cmd === 'SMEMBERS') {
          const s = sets.get(args[1]);
          safeWrite(encodeArray(s ? [...s] : []));
        } else if (cmd === 'SUBSCRIBE') {
          for (const ch of args.slice(1)) {
            subscribedChannels.add(ch);
            if (!channels.has(ch)) channels.set(ch, new Set());
            channels.get(ch).add(socket);
            safeWrite(encodeArray(['subscribe', ch, subscribedChannels.size]));
          }
        } else if (cmd === 'UNSUBSCRIBE') {
          for (const ch of args.slice(1)) {
            subscribedChannels.delete(ch);
            channels.get(ch)?.delete(socket);
            safeWrite(encodeArray(['unsubscribe', ch, subscribedChannels.size]));
          }
        } else if (cmd === 'PUBLISH') {
          const ch = args[1];
          const msg = args[2];
          const subs = channels.get(ch);
          let delivered = 0;
          if (subs) {
            const payload = encodeArray(['message', ch, msg]);
            for (const sub of subs) {
              if (!sub.destroyed && !sub.writableEnded && sub.writable) {
                sub.write(payload);
                delivered++;
              }
            }
          }
          safeWrite(`:${delivered}\r\n`);
        } else {
          safeWrite(`-ERR unsupported command '${cmd}'\r\n`);
        }
      }
    });

    socket.on('close', () => {
      for (const ch of subscribedChannels) {
        channels.get(ch)?.delete(socket);
      }
    });
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return server;
}

export async function startLocalInfra({
  pgPort = 5432,
  redisPort = 6379,
  dataDir = undefined,
} = {}) {
  const db = new PGlite(dataDir);
  await db.waitReady;

  const existing = await db.query(
    `SELECT to_regclass('public."User"') AS tbl;`
  );
  if (!existing.rows[0]?.tbl) {
    const migrationSql = fs.readFileSync(
      path.join(ROOT_DIR, 'backend/prisma/migrations/0001_init/migration.sql'),
      'utf8'
    );
    await db.exec(migrationSql);
  }

  const pgServer = new PGLiteSocketServer({
    db,
    port: pgPort,
    host: '127.0.0.1',
    maxConnections: 30,
  });
  await pgServer.start();

  const redisServer = await startRedisDevServer(redisPort);

  return {
    db,
    pgServer,
    redisServer,
    stop: async () => {
      await new Promise((resolve) => redisServer.close(resolve));
      await pgServer.stop();
      await db.close();
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pgPort = Number(process.env.LOCAL_PG_PORT || 5432);
  const redisPort = Number(process.env.LOCAL_REDIS_PORT || 6379);
  const dataDir = path.join(ROOT_DIR, '.local-pgdata');
  fs.mkdirSync(dataDir, { recursive: true });

  const infra = await startLocalInfra({ pgPort, redisPort, dataDir });
  console.log(`Local Postgres (PGlite) listening on 127.0.0.1:${pgPort}`);
  console.log(`Local Redis (RESP2) listening on 127.0.0.1:${redisPort}`);

  const shutdown = async () => {
    await infra.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
