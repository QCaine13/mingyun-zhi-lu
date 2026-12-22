import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { decodeWorld, parseManifest } from '../../src/world/assets.ts';
import { decodeFineTile, parseFineIndex, type FineIndex, type FineReference } from '../../src/world/fine.ts';

export const ASSET_DIR = fileURLToPath(new URL('../../src/content/world/', import.meta.url));
export const OUTPUT_DIR = fileURLToPath(new URL('./preview-output/', import.meta.url));
export const ASSET_BUDGET = 8_000_000;

export function loadWorld(directory = ASSET_DIR) {
  const manifestPath = join(directory, 'manifest.json');
  const manifest = parseManifest(readFileSync(manifestPath, 'utf8'));
  const expected = new Set(['manifest.json', ...Object.values(manifest.layers).map(layer => layer.file)]);
  if (manifest.fine) expected.add('fine');
  for (const file of readdirSync(directory)) if (!expected.has(file)) throw new Error(`Unlisted world asset: ${file}`);
  let assetBytes = statSync(manifestPath).size;
  const data = new Map<string, Uint8Array>();
  for (const [name, layer] of Object.entries(manifest.layers)) {
    const stored = readFileSync(join(directory, layer.file));
    if (stored.length !== layer.storedBytes) throw new Error(`Stored size mismatch: ${name}`);
    assetBytes += stored.length;
    const bytes = layer.encoding === 'json' ? stored : gunzipSync(stored, { maxOutputLength: layer.bytes });
    if (bytes.length !== layer.bytes || createHash('sha256').update(bytes).digest('hex') !== layer.sha256) {
      throw new Error(`Content mismatch: ${name}`);
    }
    data.set(name, bytes);
  }
  assetBytes += manifest.fine?.storedBytes ?? 0;
  if (assetBytes > ASSET_BUDGET) throw new Error(`World assets exceed budget: ${assetBytes} bytes`);
  return { world: decodeWorld(manifest, data), manifest, assetBytes };
}

export function loadFineIndex(reference: FineReference, directory = ASSET_DIR): FineIndex {
  const bytes = readFileSync(join(directory, reference.file));
  if (bytes.byteLength !== reference.bytes || createHash('sha256').update(bytes).digest('hex') !== reference.sha256) {
    throw new Error('Fine coast index size or hash mismatch');
  }
  return parseFineIndex(bytes.toString('utf8'));
}

export function loadFineTile(index: FineIndex, id: string, directory = ASSET_DIR) {
  const tile = index.tiles[id];
  if (!tile?.file) return decodeFineTile(index, id);
  const stored = readFileSync(join(directory, 'fine', tile.file));
  if (stored.length !== tile.storedBytes) throw new Error(`Stored coast tile size mismatch: ${id}`);
  const bytes = gunzipSync(stored, { maxOutputLength: tile.bytes });
  if (createHash('sha256').update(bytes).digest('hex') !== tile.sha256) throw new Error(`Coast tile hash mismatch: ${id}`);
  return decodeFineTile(index, id, bytes);
}
