import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { loadBrowserWorld } from '../src/world/browser.ts';
import { depthAt, windAt } from '../src/world/index.ts';
import { ASSET_DIR, loadWorld } from '../tools/world/load.ts';

test('the browser loader decodes the committed gzip files without a server', async t => {
  const fetchAsset = t.mock.method(globalThis, 'fetch', async (url: URL) => {
    return new Response(new Uint8Array(readFileSync(join(ASSET_DIR, url.pathname.split('/').at(-1)!))));
  });
  const world = await loadBrowserWorld(new URL('https://static.example.test/world/'));
  const { world: nodeWorld, manifest } = loadWorld();
  assert.equal(fetchAsset.mock.callCount(), Object.keys(manifest.layers).length + 1);
  assert.deepEqual(world.grid, nodeWorld.grid);
  assert.deepEqual(world.ports, nodeWorld.ports);
  assert.equal(depthAt(world, [-123.393, -48.877]), 'abyss');
  assert.deepEqual(windAt(world, [65, 15], { month: 7, day: 16 }), windAt(nodeWorld, [65, 15], { month: 7, day: 16 }));
});

test('the browser loader accepts already-inflated responses and still verifies SHA-256', async t => {
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const file = url.pathname.split('/').at(-1)!;
    const raw = readFileSync(join(ASSET_DIR, file));
    return new Response(new Uint8Array(file.endsWith('.gz') ? gunzipSync(raw) : raw));
  });
  const world = await loadBrowserWorld(new URL('https://dev.example.test/world/'));
  const { world: nodeWorld } = loadWorld();
  assert.deepEqual(world.grid, nodeWorld.grid);
  assert.deepEqual(world.ports, nodeWorld.ports);

  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const file = url.pathname.split('/').at(-1)!;
    const raw = readFileSync(join(ASSET_DIR, file));
    const bytes = new Uint8Array(file.endsWith('.gz') ? gunzipSync(raw) : raw);
    if (file.endsWith('.gz')) bytes[bytes.length - 1] ^= 0xff;
    return new Response(bytes);
  });
  await assert.rejects(() => loadBrowserWorld(new URL('https://dev.example.test/world/')), /Content mismatch/);
});
