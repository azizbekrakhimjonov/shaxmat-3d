import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

type PieceColor = 'w' | 'b';
type PieceType = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';
type PromotionPiece = 'queen' | 'rook' | 'bishop' | 'knight';

interface Coord {
  r: number;
  c: number;
}

interface ServerPiece {
  type: PieceType;
  color: PieceColor;
  hasMoved: boolean;
}

interface EnPassantState {
  r: number;
  c: number;
  pawnR: number;
  pawnC: number;
}

interface ServerMoveCandidate {
  r: number;
  c: number;
  capture: boolean;
  enPassant?: boolean;
  epPawnR?: number;
  epPawnC?: number;
  castle?: 'k' | 'q';
  rookFromC?: number;
  rookToC?: number;
}

interface RoomMove {
  seq: number;
  color: PieceColor;
  from: Coord;
  to: Coord;
  promotion: PromotionPiece;
  capture: boolean;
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
  board: (ServerPiece | null)[][];
  enPassant: EnPassantState | null;
  halfMoveClock: number;
  turn: PieceColor;
  moves: RoomMove[];
  resetCount: number;
  winner: PieceColor | 'draw' | null;
  endReason: 'checkmate' | 'resign' | 'draw' | null;
  drawDetail: string | null;
  createdAt: number;
  updatedAt: number;
  clients: Map<Response, string>;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const VALID_PROMOTIONS = new Set<PromotionPiece>(['queen', 'rook', 'bishop', 'knight']);

const rooms = new Map<string, RoomRecord>();

function createInitialBoard(): (ServerPiece | null)[][] {
  const board: (ServerPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array<ServerPiece | null>(8).fill(null)
  );
  const backRow: PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  for (let c = 0; c < 8; c++) {
    board[7][c] = { type: backRow[c], color: 'w', hasMoved: false };
    board[6][c] = { type: 'pawn', color: 'w', hasMoved: false };
    board[1][c] = { type: 'pawn', color: 'b', hasMoved: false };
    board[0][c] = { type: backRow[c], color: 'b', hasMoved: false };
  }
  return board;
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function getPseudoMoves(
  r: number,
  c: number,
  board: (ServerPiece | null)[][],
  ep: EnPassantState | null
): ServerMoveCandidate[] {
  const piece = board[r]?.[c];
  if (!piece) return [];
  const moves: ServerMoveCandidate[] = [];
  const { type, color } = piece;
  const dir = color === 'w' ? -1 : 1;

  const tryAdd = (nr: number, nc: number): boolean => {
    if (!inBounds(nr, nc)) return false;
    const target = board[nr][nc];
    if (!target) {
      moves.push({ r: nr, c: nc, capture: false });
      return true;
    }
    if (target.color !== color) {
      moves.push({ r: nr, c: nc, capture: true });
    }
    return false;
  };

  if (type === 'pawn') {
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ r: r + dir, c, capture: false });
      const startRow = color === 'w' ? 6 : 1;
      if (r === startRow && !board[r + dir * 2][c]) {
        moves.push({ r: r + dir * 2, c, capture: false });
      }
    }
    for (const dc of [-1, 1]) {
      if (!inBounds(r + dir, c + dc)) continue;
      const target = board[r + dir][c + dc];
      if (target && target.color !== color) {
        moves.push({ r: r + dir, c: c + dc, capture: true });
      } else if (
        ep &&
        r === ep.pawnR &&
        c + dc === ep.pawnC &&
        r + dir === ep.r &&
        !target &&
        board[ep.pawnR]?.[ep.pawnC]?.color !== color
      ) {
        moves.push({
          r: r + dir,
          c: c + dc,
          capture: true,
          enPassant: true,
          epPawnR: ep.pawnR,
          epPawnC: ep.pawnC,
        });
      }
    }
  } else if (type === 'knight') {
    const jumps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) tryAdd(r + dr, c + dc);
  } else if (type === 'king') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr !== 0 || dc !== 0) tryAdd(r + dr, c + dc);
      }
    }
  } else {
    const dirs: [number, number][] = [];
    if (type === 'rook' || type === 'queen') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    if (type === 'bishop' || type === 'queen') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    for (const [dr, dc] of dirs) {
      for (let step = 1; step < 8; step++) {
        if (!tryAdd(r + dr * step, c + dc * step)) break;
      }
    }
  }
  return moves;
}

function isKingInCheckServer(color: PieceColor, board: (ServerPiece | null)[][]): boolean {
  let kingR = -1;
  let kingC = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'king') {
        kingR = r;
        kingC = c;
        break;
      }
    }
    if (kingR !== -1) break;
  }
  if (kingR === -1) return true;
  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === opp) {
        const oppMoves = getPseudoMoves(r, c, board, null);
        if (oppMoves.some((m) => m.r === kingR && m.c === kingC)) return true;
      }
    }
  }
  return false;
}

function getLegalMovesServer(
  r: number,
  c: number,
  board: (ServerPiece | null)[][],
  ep: EnPassantState | null
): ServerMoveCandidate[] {
  const piece = board[r]?.[c];
  if (!piece) return [];
  const pseudo = getPseudoMoves(r, c, board, ep);
  const legal: ServerMoveCandidate[] = [];

  for (const m of pseudo) {
    const savedTarget = board[m.r][m.c];
    const savedEpPawn = m.enPassant && m.epPawnR !== undefined && m.epPawnC !== undefined
      ? board[m.epPawnR][m.epPawnC]
      : null;

    board[m.r][m.c] = piece;
    board[r][c] = null;
    if (m.enPassant && m.epPawnR !== undefined && m.epPawnC !== undefined) {
      board[m.epPawnR][m.epPawnC] = null;
    }

    const inCheck = isKingInCheckServer(piece.color, board);

    board[r][c] = piece;
    board[m.r][m.c] = savedTarget;
    if (m.enPassant && m.epPawnR !== undefined && m.epPawnC !== undefined) {
      board[m.epPawnR][m.epPawnC] = savedEpPawn;
    }

    if (!inCheck) legal.push(m);
  }

  // Castling
  const homeRow = piece.color === 'w' ? 7 : 0;
  if (
    piece.type === 'king' &&
    !piece.hasMoved &&
    r === homeRow &&
    c === 4 &&
    !isKingInCheckServer(piece.color, board)
  ) {
    const kRook = board[homeRow][7];
    if (
      kRook &&
      kRook.type === 'rook' &&
      kRook.color === piece.color &&
      !kRook.hasMoved &&
      !board[homeRow][5] &&
      !board[homeRow][6]
    ) {
      board[homeRow][5] = piece;
      board[homeRow][4] = null;
      const checkF = isKingInCheckServer(piece.color, board);
      board[homeRow][6] = piece;
      board[homeRow][5] = null;
      const checkG = isKingInCheckServer(piece.color, board);
      board[homeRow][4] = piece;
      board[homeRow][6] = null;
      if (!checkF && !checkG) {
        legal.push({ r: homeRow, c: 6, capture: false, castle: 'k', rookFromC: 7, rookToC: 5 });
      }
    }

    const qRook = board[homeRow][0];
    if (
      qRook &&
      qRook.type === 'rook' &&
      qRook.color === piece.color &&
      !qRook.hasMoved &&
      !board[homeRow][1] &&
      !board[homeRow][2] &&
      !board[homeRow][3]
    ) {
      board[homeRow][3] = piece;
      board[homeRow][4] = null;
      const checkD = isKingInCheckServer(piece.color, board);
      board[homeRow][2] = piece;
      board[homeRow][3] = null;
      const checkC = isKingInCheckServer(piece.color, board);
      board[homeRow][4] = piece;
      board[homeRow][2] = null;
      if (!checkD && !checkC) {
        legal.push({ r: homeRow, c: 2, capture: false, castle: 'q', rookFromC: 0, rookToC: 3 });
      }
    }
  }

  return legal;
}

function hasAnyLegalMoveServer(
  color: PieceColor,
  board: (ServerPiece | null)[][],
  ep: EnPassantState | null
): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color) {
        if (getLegalMovesServer(r, c, board, ep).length > 0) return true;
      }
    }
  }
  return false;
}

function isInsufficientMaterialServer(board: (ServerPiece | null)[][]): boolean {
  const whiteMinors: { type: PieceType; sqColor: number }[] = [];
  const blackMinors: { type: PieceType; sqColor: number }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'king') continue;
      if (p.type === 'pawn' || p.type === 'rook' || p.type === 'queen') return false;
      const entry = { type: p.type, sqColor: (r + c) % 2 };
      if (p.color === 'w') whiteMinors.push(entry);
      else blackMinors.push(entry);
    }
  }
  const total = whiteMinors.length + blackMinors.length;
  if (total <= 1) return true;
  if (
    whiteMinors.length === 1 &&
    blackMinors.length === 1 &&
    whiteMinors[0].type === 'bishop' &&
    blackMinors[0].type === 'bishop' &&
    whiteMinors[0].sqColor === blackMinors[0].sqColor
  ) {
    return true;
  }
  return false;
}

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

function isPlayerOnline(room: RoomRecord, color: PieceColor): boolean {
  const seatToken = room.tokens[color];
  if (!seatToken) return false;
  for (const tok of room.clients.values()) {
    if (tok === seatToken) return true;
  }
  return false;
}

function toPublicRoom(room: RoomRecord) {
  return {
    code: room.code,
    status: room.status,
    whiteJoined: Boolean(room.tokens.w),
    blackJoined: Boolean(room.tokens.b),
    whiteOnline: isPlayerOnline(room, 'w'),
    blackOnline: isPlayerOnline(room, 'b'),
    spectatorCount: room.spectatorTokens.size,
    turn: room.turn,
    moves: room.moves,
    resetCount: room.resetCount,
    winner: room.winner,
    endReason: room.endReason,
    drawDetail: room.drawDetail,
    updatedAt: room.updatedAt,
  };
}

function broadcastRoom(room: RoomRecord) {
  const payload = `data: ${JSON.stringify({ type: 'room_state', room: toPublicRoom(room) })}\n\n`;
  for (const res of room.clients.keys()) {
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

  app.use('/api/rooms', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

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
      board: createInitialBoard(),
      enPassant: null,
      halfMoveClock: 0,
      turn: 'w',
      moves: [],
      resetCount: 0,
      winner: null,
      endReason: null,
      drawDetail: null,
      createdAt: now,
      updatedAt: now,
      clients: new Map<Response, string>(),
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

  app.post('/api/rooms/:code/leave', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const room = code ? rooms.get(code) : undefined;
    if (!room) {
      res.json({ ok: true });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = String(body.playerToken ?? '');
    const seat = getSeatColor(room, token);
    if (seat === 'spectator') {
      room.spectatorTokens.delete(token);
    } else if ((seat === 'w' || seat === 'b') && room.moves.length === 0 && !room.winner) {
      // Free seat cleanly if match has not started yet
      room.tokens[seat] = null;
      room.status = 'waiting';
    }
    for (const [clientRes, clientTok] of room.clients.entries()) {
      if (clientTok === token) {
        room.clients.delete(clientRes);
      }
    }
    room.updatedAt = Date.now();
    broadcastRoom(room);
    res.json({ ok: true });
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

    const token = String(req.query.playerToken ?? '');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    room.clients.set(res, token);
    broadcastRoom(room);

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
      if (room.clients.delete(res)) {
        broadcastRoom(room);
      }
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

    const { from, to } = body;
    if (from.r === to.r && from.c === to.c) {
      res.status(400).json({ ok: false, error: 'NO_OP_MOVE', message: 'Origin and destination cannot match.' });
      return;
    }

    const movingPiece = room.board[from.r]?.[from.c];
    if (!movingPiece || movingPiece.color !== seat) {
      res.status(400).json({ ok: false, error: 'ILLEGAL_MOVE', message: 'No matching piece on origin square.' });
      return;
    }

    const legalMoves = getLegalMovesServer(from.r, from.c, room.board, room.enPassant);
    const chosen = legalMoves.find((m) => m.r === to.r && m.c === to.c);
    if (!chosen) {
      res.status(400).json({ ok: false, error: 'ILLEGAL_MOVE', message: 'Illegal chess move.' });
      return;
    }

    const promoRaw = String(body.promotion ?? 'queen').toLowerCase() as PromotionPiece;
    const promotion: PromotionPiece = VALID_PROMOTIONS.has(promoRaw) ? promoRaw : 'queen';

    const targetBefore = room.board[to.r][to.c];
    const isCapture = Boolean(targetBefore || chosen.enPassant);

    // Apply move authoritatively on server board
    if (chosen.enPassant && chosen.epPawnR !== undefined && chosen.epPawnC !== undefined) {
      room.board[chosen.epPawnR][chosen.epPawnC] = null;
    }
    room.board[from.r][from.c] = null;

    if (movingPiece.type === 'pawn' && (to.r === 0 || to.r === 7)) {
      room.board[to.r][to.c] = { type: promotion, color: seat, hasMoved: true };
    } else {
      movingPiece.hasMoved = true;
      room.board[to.r][to.c] = movingPiece;
    }

    if (chosen.castle && chosen.rookFromC !== undefined && chosen.rookToC !== undefined) {
      const rook = room.board[from.r][chosen.rookFromC];
      if (rook) {
        rook.hasMoved = true;
        room.board[from.r][chosen.rookToC] = rook;
        room.board[from.r][chosen.rookFromC] = null;
      }
    }

    if (movingPiece.type === 'pawn' && Math.abs(to.r - from.r) === 2) {
      room.enPassant = {
        r: (from.r + to.r) / 2,
        c: to.c,
        pawnR: to.r,
        pawnC: to.c,
      };
    } else {
      room.enPassant = null;
    }

    room.halfMoveClock = movingPiece.type === 'pawn' || isCapture ? 0 : room.halfMoveClock + 1;

    const move: RoomMove = {
      seq: room.moves.length + 1,
      color: seat,
      from: { r: from.r, c: from.c },
      to: { r: to.r, c: to.c },
      promotion,
      capture: isCapture,
      ts: Date.now(),
    };

    room.moves.push(move);
    const nextTurn: PieceColor = seat === 'w' ? 'b' : 'w';
    room.turn = nextTurn;

    // Server-authoritative game termination detection
    const nextHasLegal = hasAnyLegalMoveServer(nextTurn, room.board, room.enPassant);
    const nextInCheck = isKingInCheckServer(nextTurn, room.board);

    if (!nextHasLegal) {
      if (nextInCheck) {
        room.winner = seat;
        room.endReason = 'checkmate';
        room.drawDetail = null;
      } else {
        room.winner = 'draw';
        room.endReason = 'draw';
        room.drawDetail = 'Stalemate — No Legal Moves';
      }
      room.status = 'finished';
    } else if (isInsufficientMaterialServer(room.board)) {
      room.winner = 'draw';
      room.endReason = 'draw';
      room.drawDetail = 'Draw — Insufficient Material';
      room.status = 'finished';
    } else if (room.halfMoveClock >= 100) {
      room.winner = 'draw';
      room.endReason = 'draw';
      room.drawDetail = 'Draw — 50-Move Rule';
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

    if ((!room.tokens.w || !room.tokens.b) && room.moves.length === 0) {
      res.status(409).json({
        ok: false,
        error: 'MATCH_NOT_STARTED',
        message: 'Wait for an opponent to join before resigning.',
      });
      return;
    }

    room.winner = seat === 'w' ? 'b' : 'w';
    room.endReason = 'resign';
    room.drawDetail = null;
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

    room.board = createInitialBoard();
    room.enPassant = null;
    room.halfMoveClock = 0;
    room.moves = [];
    room.turn = 'w';
    room.winner = null;
    room.endReason = null;
    room.drawDetail = null;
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
