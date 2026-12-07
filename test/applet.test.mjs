import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();

test('HUD and Modals in src/App.tsx include Solo, Online Multiplayer, Resign, and Pawn Promotion controls', () => {
  const appTsx = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');

  for (const requiredId of [
    'btn-lobby',
    'room-pill',
    'btn-resign',
    'btn-side-toggle',
    'btn-ai-move',
    'btn-reset',
    'btn-cam-player',
    'btn-cam-top',
    'btn-cam-side',
    'btn-cam-wide',
    'btn-hide-ui',
    'controls-hint',
    'captured-tray',
    'lobby-modal',
    'btn-create-room',
    'btn-join-room',
    'input-room-code',
    'promotion-modal',
    'btn-promo-queen',
    'btn-promo-rook',
    'btn-promo-bishop',
    'btn-promo-knight',
  ]) {
    assert.ok(appTsx.includes(`id="${requiredId}"`), `Missing required HUD/modal control #${requiredId}`);
  }
});

test('Backend server.ts defines authoritative multiplayer room API endpoints', () => {
  const serverTs = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');
  for (const route of [
    '/api/rooms/create',
    '/api/rooms/join',
    '/api/rooms/:code/state',
    '/api/rooms/:code/events',
    '/api/rooms/:code/move',
    '/api/rooms/:code/resign',
    '/api/rooms/:code/reset',
  ]) {
    assert.ok(serverTs.includes(route), `Missing multiplayer route ${route} in server.ts`);
  }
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
