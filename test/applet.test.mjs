import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();

test('HUD and Modals in src/App.tsx include Solo, Online Multiplayer, Presence, Resign, and Pawn Promotion controls', () => {
  const appTsx = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');

  for (const requiredId of [
    'btn-lobby',
    'room-pill',
    'btn-resign',
    'btn-side-toggle',
    'btn-undo',
    'btn-bot-level',
    'btn-ai-move',
    'btn-puzzles',
    'btn-reset',
    'btn-cam-player',
    'btn-cam-top',
    'btn-cam-side',
    'btn-cam-wide',
    'btn-sound',
    'btn-quality',
    'btn-hide-ui',
    'controls-hint',
    'captured-tray',
    'puzzle-bar',
    'btn-puzzle-hint',
    'btn-puzzle-retry',
    'btn-puzzle-prev',
    'btn-puzzle-next',
    'btn-puzzle-exit',
    'lobby-modal',
    'tab-multi',
    'tab-single',
    'tab-puzzles',
    'panel-puzzles',
    'pick-ai-lvl-1',
    'pick-ai-lvl-2',
    'pick-ai-lvl-3',
    'pick-ai-lvl-4',
    'btn-create-room',
    'btn-join-room',
    'input-room-code',
    'presence-white',
    'presence-black',
    'modal-seat-label',
    'btn-swap-rematch',
    'promotion-modal',
    'btn-promo-queen',
    'btn-promo-rook',
    'btn-promo-bishop',
    'btn-promo-knight',
  ]) {
    assert.ok(appTsx.includes(`id="${requiredId}"`), `Missing required HUD/modal control #${requiredId}`);
  }
});

test('src/puzzles.ts provides 100 unique puzzles across easy, medium, and hard tiers', () => {
  const puzzlesTs = fs.readFileSync(path.join(ROOT, 'src/puzzles.ts'), 'utf-8');
  const marker = 'export const CHESS_PUZZLES: ChessPuzzle[] = ';
  const idx = puzzlesTs.indexOf(marker);
  assert.ok(idx >= 0, 'Missing CHESS_PUZZLES export');
  const jsonText = puzzlesTs.slice(idx + marker.length).trim().replace(/;\s*$/, '');
  const puzzles = JSON.parse(jsonText);

  assert.equal(puzzles.length, 100, 'Expected exact 100 puzzles');
  const fens = new Set();
  const counts = { easy: 0, medium: 0, hard: 0 };
  puzzles.forEach((p, i) => {
    assert.equal(p.id, i + 1, `Unexpected puzzle id at index ${i}`);
    assert.ok(p.title && p.theme && p.hint && p.fen, `Incomplete puzzle #${p.id}`);
    assert.ok(Array.isArray(p.moves) && p.moves.length >= 1, `Missing moves on puzzle #${p.id}`);
    assert.ok(p.difficulty in counts, `Invalid difficulty on puzzle #${p.id}`);
    assert.ok(!fens.has(p.fen), `Duplicate FEN found at puzzle #${p.id}`);
    fens.add(p.fen);
    counts[p.difficulty] += 1;
  });
  assert.deepEqual(counts, { easy: 35, medium: 35, hard: 30 });
});

test('Backend server.ts defines authoritative multiplayer room API endpoints and chess validator', () => {
  const serverTs = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');
  for (const route of [
    '/api/rooms/create',
    '/api/rooms/join',
    '/api/rooms/:code/leave',
    '/api/rooms/:code/state',
    '/api/rooms/:code/events',
    '/api/rooms/:code/move',
    '/api/rooms/:code/resign',
    '/api/rooms/:code/reset',
  ]) {
    assert.ok(serverTs.includes(route), `Missing multiplayer route ${route} in server.ts`);
  }
  assert.ok(serverTs.includes('getLegalMovesServer'), 'Missing server-side move legality check');
});

test('src/pieceDesign.ts includes Roman numeral and alphabet board border generator and Rook watchtower details', () => {
  const designTs = fs.readFileSync(path.join(ROOT, 'src/pieceDesign.ts'), 'utf-8');
  assert.ok(designTs.includes('createBoardCoordinateBorder'), 'Missing createBoardCoordinateBorder export');
  assert.ok(designTs.includes("'VIII'"), 'Missing Roman numeral board border labels');
  assert.ok(designTs.includes("'A', 'B', 'C'"), 'Missing alphabet board border labels');
  assert.ok(designTs.includes('rookLanternCrystal'), 'Missing upgraded Rook Watchtower beacon crystal');
});

test('All 7 compressed 3D assets (.glb.gz.b64) decode and gunzip to valid glTF 2.0 binary models', () => {
  const expectedModels = [
    'option8_cathedral',
    'pawn_white',
    'rook_white',
    'knight_white',
    'bishop_white',
    'queen_white',
    'king_white'
  ];

  for (const name of expectedModels) {
    const b64Path = path.join(ROOT, 'public/assets/glb', `${name}.glb.gz.b64`);
    assert.ok(fs.existsSync(b64Path), `Missing 3D asset ${b64Path}`);
    const b64Text = fs.readFileSync(b64Path, 'utf-8').trim();
    assert.ok(b64Text.length > 1000, `Asset ${name}.glb.gz.b64 is unexpectedly small`);

    const gzBuf = Buffer.from(b64Text, 'base64');
    const glbBuf = zlib.gunzipSync(gzBuf);

    const magic = glbBuf.toString('ascii', 0, 4);
    const version = glbBuf.readUInt32LE(4);
    const totalLen = glbBuf.readUInt32LE(8);
    assert.equal(magic, 'glTF', `Invalid glTF magic header for ${name}`);
    assert.equal(version, 2, `Invalid glTF version for ${name}`);
    assert.equal(totalLen, glbBuf.length, `Mismatched glTF byte length for ${name}`);
  }
});

test('Live server.ts enforces seat ownership, chess move legality, checkmate detection, and swap-sides rematch', async () => {
  const TEST_PORT = 3198;
  const child = spawn('node', ['server.ts'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(TEST_PORT), NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const base = `http://127.0.0.1:${TEST_PORT}`;
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${base}/api/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, 'Test server failed to start');

    const post = (p, body) =>
      fetch(`${base}${p}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).then(async (r) => ({ status: r.status, body: await r.json() }));

    // 1. Create room as White
    const cRes = await post('/api/rooms/create', { preferredColor: 'w', playerToken: 'white_tok_123456' });
    assert.equal(cRes.status, 200);
    assert.equal(cRes.body.color, 'w');
    const code = cRes.body.code;

    // 2. Resigning before opponent joins or any move is rejected
    const earlyResign = await post(`/api/rooms/${code}/resign`, { playerToken: 'white_tok_123456' });
    assert.equal(earlyResign.status, 409);

    // 3. Refresh/rejoin with same token keeps White seat
    const rejoinW = await post('/api/rooms/join', { code, playerToken: 'white_tok_123456' });
    assert.equal(rejoinW.body.color, 'w');

    // 4. Player 2 joins as Black
    const jB = await post('/api/rooms/join', { code, playerToken: 'black_tok_123456' });
    assert.equal(jB.body.color, 'b');
    assert.equal(jB.body.room.status, 'playing');

    // 5. Player 3 joins as Spectator and cannot move
    const jSpec = await post('/api/rooms/join', { code, playerToken: 'spec_tok_1234567' });
    assert.equal(jSpec.body.color, 'spectator');
    const specMove = await post(`/api/rooms/${code}/move`, {
      playerToken: 'spec_tok_1234567',
      from: { r: 6, c: 4 },
      to: { r: 4, c: 4 },
    });
    assert.equal(specMove.status, 403);

    // 6. Illegal move by White is rejected with 400
    const badMove = await post(`/api/rooms/${code}/move`, {
      playerToken: 'white_tok_123456',
      from: { r: 6, c: 4 },
      to: { r: 2, c: 4 },
    });
    assert.equal(badMove.status, 400);
    assert.equal(badMove.body.error, 'ILLEGAL_MOVE');

    // 7. Play Fool's Mate (1. f3 e5 2. g4 Qh4#) and verify server detects checkmate
    const m1 = await post(`/api/rooms/${code}/move`, {
      playerToken: 'white_tok_123456',
      from: { r: 6, c: 5 },
      to: { r: 5, c: 5 },
    });
    assert.equal(m1.status, 200);
    const m2 = await post(`/api/rooms/${code}/move`, {
      playerToken: 'black_tok_123456',
      from: { r: 1, c: 4 },
      to: { r: 3, c: 4 },
    });
    assert.equal(m2.status, 200);
    const m3 = await post(`/api/rooms/${code}/move`, {
      playerToken: 'white_tok_123456',
      from: { r: 6, c: 6 },
      to: { r: 4, c: 6 },
    });
    assert.equal(m3.status, 200);
    const m4 = await post(`/api/rooms/${code}/move`, {
      playerToken: 'black_tok_123456',
      from: { r: 0, c: 3 },
      to: { r: 4, c: 7 },
    });
    assert.equal(m4.status, 200);
    assert.equal(m4.body.room.status, 'finished');
    assert.equal(m4.body.room.endReason, 'checkmate');
    assert.equal(m4.body.room.winner, 'b');

    // 8. Swap sides rematch flips White/Black tokens
    const rst = await post(`/api/rooms/${code}/reset`, {
      playerToken: 'white_tok_123456',
      swapSides: true,
    });
    assert.equal(rst.status, 200);
    assert.equal(rst.body.yourColor, 'b');
    assert.equal(rst.body.room.turn, 'w');
    assert.equal(rst.body.room.moves.length, 0);
  } finally {
    child.kill('SIGTERM');
  }
});
