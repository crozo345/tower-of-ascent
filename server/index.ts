import http from 'node:http';
import {existsSync, mkdirSync, readFileSync, statSync} from 'node:fs';
import {extname, join, resolve} from 'node:path';
import {homedir} from 'node:os';
import {attachRoom} from './room';
import {Economy} from './economy';
import { URL } from 'node:url';
import { LeaderboardEngine } from './verifier.ts';
import { loadPersistedRecords, savePersistedRecords } from './store.ts';

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function resolveCorsOrigin(req: http.IncomingMessage): string {
  if (ALLOWED_ORIGINS.includes('*')) return '*';
  const incoming = req.headers.origin ?? '';
  if (incoming && ALLOWED_ORIGINS.includes(incoming)) return incoming;
  return ALLOWED_ORIGINS[0] || '*';
}

const engine = new LeaderboardEngine(loadPersistedRecords());
let roomManagerRef: ReturnType<typeof attachRoom>['manager'] | null = null;

const DIST_DIR = resolve(process.cwd(), 'dist');
const HAS_DIST = existsSync(join(DIST_DIR, 'index.html'));
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

function tryServeStatic(pathname: string, res: http.ServerResponse): boolean {
  if (!HAS_DIST) return false;
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const full = resolve(DIST_DIR, rel);
  if (!full.startsWith(DIST_DIR)) return false;
  let target = full;
  if (!existsSync(target) || statSync(target).isDirectory()) {
    if (pathname.startsWith('/api/') || pathname.includes('.')) return false;
    target = join(DIST_DIR, 'index.html');
    if (!existsSync(target)) return false;
  }
  const ext = extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const isHashedAsset = rel.startsWith('assets/');
  const cacheControl =
    ext === '.html'
      ? 'no-cache, no-store, must-revalidate'
      : isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400';
  const buf = readFileSync(target);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': String(buf.length),
    'Cache-Control': cacheControl,
  });
  res.end(buf);
  return true;
}

function sendJson(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  status: number,
  body: unknown
): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': resolveCorsOrigin(req),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 16384) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
      }
    });
    req.on('end', () => {
      if (!data.trim()) return resolve({});
      try {
        resolve(JSON.parse(data) as Record<string, unknown>);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (!req.url || !req.method) {
    return sendJson(req, res, 400, { ok: false, error: 'BAD_REQUEST' });
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': resolveCorsOrigin(req),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(req, res, 200, {
        ok: true,
        service: 'tower-of-ascent-online',
        wsPath: '/world',
        healthPath: '/api/health',
      });
    }

    if (req.method === 'GET' && pathname === '/' && !HAS_DIST) {
      return sendJson(req, res, 200, {
        ok: true,
        service: 'tower-of-ascent-online',
        wsPath: '/world',
        healthPath: '/api/health',
      });
    }

    if (req.method === 'GET' && pathname === '/api/rooms') {
      const q = parsedUrl.searchParams.get('q') ?? '';
      const filter = parsedUrl.searchParams.get('filter') ?? 'all';
      const data = roomManagerRef
        ? roomManagerRef.listRooms({ query: q, filter })
        : { totalOnline: 0, activeRooms: 0, maxRoomPlayers: 12, rooms: [] };
      return sendJson(req, res, 200, { ok: true, ...data });
    }

    if (req.method === 'GET' && pathname === '/api/leaderboard') {
      const modeParam = parsedUrl.searchParams.get('mode') === 'classic' ? 'classic' : 'checkpoint';
      const periodParam = parsedUrl.searchParams.get('period') === 'weekly' ? 'weekly' : 'alltime';
      const limit = Number(parsedUrl.searchParams.get('limit') || 20);
      const entries = engine.getLeaderboard(modeParam, limit, periodParam);
      const weeklyEntries = engine.getLeaderboard(modeParam, limit, 'weekly');
      const allTimeEntries = engine.getLeaderboard(modeParam, limit, 'alltime');
      return sendJson(req, res, 200, {
        ok: true,
        mode: modeParam,
        period: periodParam,
        entries,
        top3: entries.slice(0, 3),
        weeklyEntries,
        weeklyTop3: weeklyEntries.slice(0, 3),
        allTimeEntries,
        allTimeTop10: allTimeEntries.slice(0, 10),
      });
    }

    if (req.method === 'POST' && pathname === '/api/runs/start') {
      const body = await readJsonBody(req);
      const started = engine.startRun({
        playerId: typeof body.playerId === 'string' ? body.playerId : undefined,
        nickname: typeof body.nickname === 'string' ? body.nickname : undefined,
        mode: typeof body.mode === 'string' ? body.mode : undefined,
        characterId: typeof body.characterId === 'string' ? body.characterId : undefined,
        skinId: typeof body.skinId === 'string' ? body.skinId : undefined,
        showHalo: typeof body.showHalo === 'boolean' ? body.showHalo : undefined,
        outfit: body.outfit,
      });
      return sendJson(req, res, 200, { ok: true, ...started });
    }

    if (req.method === 'POST' && pathname === '/api/runs/checkpoint') {
      const body = await readJsonBody(req);
      const result = engine.recordFloorProgress({
        runId: String(body.runId ?? ''),
        runToken: String(body.runToken ?? ''),
        floor: Number(body.floor ?? 0),
      });
      return sendJson(req, res, result.ok ? 200 : 400, result);
    }

    if (req.method === 'POST' && pathname === '/api/runs/complete') {
      const body = await readJsonBody(req);
      const result = engine.completeRun({
        runId: String(body.runId ?? ''),
        runToken: String(body.runToken ?? ''),
        clientElapsedMs: Number(body.clientElapsedMs ?? 0),
        falls: Number(body.falls ?? 0),
        coins: Number(body.coins ?? 0),
        playerId: typeof body.playerId === 'string' ? body.playerId : undefined,
        nickname: typeof body.nickname === 'string' ? body.nickname : undefined,
        characterId: typeof body.characterId === 'string' ? body.characterId : undefined,
        skinId: typeof body.skinId === 'string' ? body.skinId : undefined,
        showHalo: typeof body.showHalo === 'boolean' ? body.showHalo : undefined,
        outfit: body.outfit,
      });
      if (result.ok) {
        savePersistedRecords(engine.getRecords());
      }
      return sendJson(req, res, result.ok ? 200 : 400, result);
    }

    if (req.method === 'POST' && pathname === '/api/leaderboard/profile') {
      const body = await readJsonBody(req);
      const result = engine.syncPlayerProfile({
        playerId: typeof body.playerId === 'string' ? body.playerId : undefined,
        nickname: typeof body.nickname === 'string' ? body.nickname : undefined,
        characterId: typeof body.characterId === 'string' ? body.characterId : undefined,
        skinId: typeof body.skinId === 'string' ? body.skinId : undefined,
        showHalo: typeof body.showHalo === 'boolean' ? body.showHalo : undefined,
        outfit: body.outfit,
      });
      if (result.ok && result.updated > 0) {
        savePersistedRecords(engine.getRecords());
      }
      return sendJson(req, res, result.ok ? 200 : 400, result);
    }

    // Optional Player Accounts & Outfit Sync (guests remain 100% supported without login!)
    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const result = economy.registerAccount(
        String(body.username ?? ''),
        String(body.password ?? ''),
        typeof body.guestToken === 'string' ? body.guestToken : undefined,
        body.outfit
      );
      return sendJson(req, res, result.ok ? 200 : 400, result);
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const result = economy.loginAccount(
        String(body.username ?? ''),
        String(body.password ?? '')
      );
      return sendJson(req, res, result.ok ? 200 : 401, result);
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const token = parsedUrl.searchParams.get('token') ?? '';
      const profile = economy.getAuthProfile(token);
      if (!profile) return sendJson(req, res, 404, { ok: false, error: 'NOT_FOUND' });
      return sendJson(req, res, 200, { ok: true, ...profile });
    }

    if (req.method === 'POST' && pathname === '/api/account/outfit') {
      const body = await readJsonBody(req);
      const token = typeof body.token === 'string' ? body.token : '';
      const identity = token ? economy.identify(token) : null;
      if (!identity) return sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      const outfit = economy.saveOutfit(identity.id, body.outfit);
      return sendJson(req, res, 200, { ok: true, outfit });
    }

    if (req.method === 'GET' && tryServeStatic(pathname, res)) {
      return;
    }

    return sendJson(req, res, 404, { ok: false, error: 'NOT_FOUND' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    return sendJson(req, res, 400, { ok: false, error: msg });
  }
});

const directory=process.env.TOWER_DATA || resolve(homedir(),'.tower-of-ascent');
mkdirSync(directory,{recursive:true});
const economy=new Economy(resolve(directory,'players.sqlite'));
const attached=attachRoom(server,economy,{
  bots:process.env.TOWER_BOTS!=='0',
  defaultPublicMaxPlayers:Number(process.env.TOWER_ROOM_CAP || 12),
});
roomManagerRef=attached.manager;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Tower of Ascent Server] Listening on http://0.0.0.0:${PORT} (data: ${directory})`);
});

const shutdown = (signal: string) => {
  console.log(`[Tower of Ascent Server] Received ${signal}, shutting down cleanly...`);
  server.close(() => {
    try {
      economy.db.close();
    } catch {
      // Ignore already-closed SQLite handle
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 4000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
