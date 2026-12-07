import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

type PieceColor = 'w' | 'b';
type PromotionPiece = 'queen' | 'rook' | 'bishop' | 'knight';

interface Coord {
  r: number;
  c: number;
}

interface RoomMove {
  seq: number;
  color: PieceColor;
  from: Coord;
  to: Coord;
  promotion: PromotionPiece;
  ts: number;
}

interface RoomRecord {
  code: string;
  status: 'waiting' | 'playing' | 'finished';
  tokens: {
    w: string | null;
    b: string | null;
  };
  spectatorTokens: Set<string>;
  turn: PieceColor;
  moves: RoomMove[];
  resetCount: number;
  winner: PieceColor | 'draw' | null;
  endReason: 'checkmate' | 'resign' | 'draw' | null;
  createdAt: number;
  updatedAt: number;
  clients: Set<Response>;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const VALID_PROMOTIONS = new Set<PromotionPiece>(['queen', 'rook', 'bishop', 'knight']);

const rooms = new Map<string, RoomRecord>();

function normalizeCode(raw: unknown): string {
  const code = String(raw ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(code) ? code : '';
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 32; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[crypto.randomInt(ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sanitizeToken(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (/^[a-zA-Z0-9_-]{8,96}$/.test(str)) return str;
  return `tok_${crypto.randomBytes(16).toString('hex')}`;
}

function isValidCoord(v: unknown): v is Coord {
  if (!v || typeof v !== 'object') return false;
  const obj = v as Record<string, unknown>;
  const r = obj.r;
  const c = obj.c;
  return (
    typeof r === 'number' &&
    typeof c === 'number' &&
    Number.isInteger(r) &&
    Number.isInteger(c) &&
    r >= 0 &&
    r <= 7 &&
    c >= 0 &&
    c <= 7
  );
}

function toPublicRoom(room: RoomRecord) {
  return {
    code: room.code,
    status: room.status,
    whiteJoined: Boolean(room.tokens.w),
    blackJoined: Boolean(room.tokens.b),
    spectatorCount: room.spectatorTokens.size,
    turn: room.turn,
    moves: room.moves,
    resetCount: room.resetCount,
    winner: room.winner,
    endReason: room.endReason,
    updatedAt: room.updatedAt,
  };
}

function broadcastRoom(room: RoomRecord) {
  const payload = `data: ${JSON.stringify({ type: 'room_state', room: toPublicRoom(room) })}\n\n`;
  for (const res of room.clients) {
    try {
      res.write(payload);
    } catch {
      room.clients.delete(res);
    }
  }
}

function getSeatColor(room: RoomRecord, token: string): PieceColor | 'spectator' | null {
  if (!token) return null;
  if (room.tokens.w === token) return 'w';
  if (room.tokens.b === token) return 'b';
  if (room.spectatorTokens.has(token)) return 'spectator';
  return null;
}

// Periodically prune expired inactive rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS && room.clients.size === 0) {
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.post('/api/rooms/create', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pref = body.preferredColor;
    let assignedColor: PieceColor;
    if (pref === 'b') assignedColor = 'b';
    else if (pref === 'random') assignedColor = crypto.randomInt(2) === 0 ? 'w' : 'b';
    else assignedColor = 'w';

    const playerToken = sanitizeToken(body.playerToken);
    const code = generateRoomCode();
    const now = Date.now();

    const room: RoomRecord = {
      code,
      status: 'waiting',
      tokens: {
        w: assignedColor === 'w' ? playerToken : null,
        b: assignedColor === 'b' ? playerToken : null,
      },
      spectatorTokens: new Set<string>(),
      turn: 'w',
      moves: [],
      resetCount: 0,
      winner: null,
      endReason: null,
      createdAt: now,
      updatedAt: now,
      clients: new Set<Response>(),
    };
    rooms.set(code, room);

    res.json({
      ok: true,
      code,
      color: assignedColor,
      playerToken,
      room: toPublicRoom(room),
    });
  });

  app.post('/api/rooms/join', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = normalizeCode(body.code);
    if (!code) {
      res.status(400).json({ ok: false, error: 'INVALID_CODE', message: 'Enter a valid room code.' });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND', message: `Room ${code} was not found.` });
      return;
    }

    const playerToken = sanitizeToken(body.playerToken);
    let assignedColor = getSeatColor(room, playerToken);

    if (!assignedColor) {
      if (!room.tokens.w) {
        room.tokens.w = playerToken;
        assignedColor = 'w';
      } else if (!room.tokens.b) {
        room.tokens.b = playerToken;
        assignedColor = 'b';
      } else {
        room.spectatorTokens.add(playerToken);
        assignedColor = 'spectator';
      }
    }

    if (room.winner) {
      room.status = 'finished';
    } else if (room.tokens.w && room.tokens.b) {
      room.status = 'playing';
    } else {
      room.status = 'waiting';
    }
    room.updatedAt = Date.now();
    broadcastRoom(room);

    res.json({
      ok: true,
      code: room.code,
      color: assignedColor,
      playerToken,
      room: toPublicRoom(room),
    });
  });

  app.get('/api/rooms/:code/state', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      return;
    }

    const token = String(req.query.playerToken ?? '');
    const seat = getSeatColor(room, token);
    res.json({
      ok: true,
      yourColor: seat,
      room: toPublicRoom(room),
    });
  });

  app.get('/api/rooms/:code/events', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    room.clients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'room_state', room: toPublicRoom(room) })}\n\n`);

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
        room.clients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepalive);
      room.clients.delete(res);
    });
  });

  app.post('/api/rooms/:code/move', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      return;
    }

    if (room.winner || room.status === 'finished') {
      res.status(409).json({ ok: false, error: 'GAME_FINISHED', message: 'Match has already ended.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = String(body.playerToken ?? '');
    const seat = getSeatColor(room, token);
    if (seat !== 'w' && seat !== 'b') {
      res.status(403).json({ ok: false, error: 'NOT_A_PLAYER', message: 'Only seated players can move.' });
      return;
    }

    if (seat !== room.turn) {
      res.status(409).json({ ok: false, error: 'NOT_YOUR_TURN', message: 'Wait for your turn.' });
      return;
    }

    if (!isValidCoord(body.from) || !isValidCoord(body.to)) {
      res.status(400).json({ ok: false, error: 'INVALID_COORDS', message: 'Invalid square coordinates.' });
      return;
    }

    if (body.from.r === body.to.r && body.from.c === body.to.c) {
      res.status(400).json({ ok: false, error: 'NO_OP_MOVE', message: 'Origin and destination cannot match.' });
      return;
    }

    const promoRaw = String(body.promotion ?? 'queen').toLowerCase() as PromotionPiece;
    const promotion: PromotionPiece = VALID_PROMOTIONS.has(promoRaw) ? promoRaw : 'queen';

    const move: RoomMove = {
      seq: room.moves.length + 1,
      color: seat,
      from: { r: body.from.r, c: body.from.c },
      to: { r: body.to.r, c: body.to.c },
      promotion,
      ts: Date.now(),
    };

    room.moves.push(move);
    room.turn = seat === 'w' ? 'b' : 'w';
    if (body.result === 'checkmate' || body.result === 'draw') {
      room.winner = body.result === 'checkmate' ? seat : 'draw';
      room.endReason = body.result;
      room.status = 'finished';
    } else if (room.tokens.w && room.tokens.b) {
      room.status = 'playing';
    }
    room.updatedAt = Date.now();
    broadcastRoom(room);

    res.json({ ok: true, move, room: toPublicRoom(room) });
  });

  app.post('/api/rooms/:code/resign', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = String(body.playerToken ?? '');
    const seat = getSeatColor(room, token);
    if (seat !== 'w' && seat !== 'b') {
      res.status(403).json({ ok: false, error: 'NOT_A_PLAYER', message: 'Only seated players can resign.' });
      return;
    }

    if (room.winner) {
      res.json({ ok: true, room: toPublicRoom(room) });
      return;
    }

    room.winner = seat === 'w' ? 'b' : 'w';
    room.endReason = 'resign';
    room.status = 'finished';
    room.updatedAt = Date.now();
    broadcastRoom(room);

    res.json({ ok: true, room: toPublicRoom(room) });
  });

  app.post('/api/rooms/:code/reset', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.status(404).json({ ok: false, error: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = String(body.playerToken ?? '');
    const seat = getSeatColor(room, token);
    if (seat !== 'w' && seat !== 'b') {
      res.status(403).json({ ok: false, error: 'NOT_A_PLAYER', message: 'Only seated players can reset the match.' });
      return;
    }

    if (body.swapSides && room.tokens.w && room.tokens.b) {
      const prevW = room.tokens.w;
      room.tokens.w = room.tokens.b;
      room.tokens.b = prevW;
    }

    room.moves = [];
    room.turn = 'w';
    room.winner = null;
    room.endReason = null;
    room.status = room.tokens.w && room.tokens.b ? 'playing' : 'waiting';
    room.resetCount += 1;
    room.updatedAt = Date.now();
    broadcastRoom(room);

    res.json({
      ok: true,
      yourColor: getSeatColor(room, token),
      room: toPublicRoom(room),
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`MK CHESS server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MK CHESS server:', err);
  process.exit(1);
});
