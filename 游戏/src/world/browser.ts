import { decodeWorld, parseManifest } from './assets.ts';
import { decodeFineTile, parseFineIndex, type FineIndex } from './fine.ts';
import type { World } from './world.ts';

/** Load immutable versioned assets from a directory URL (with a trailing slash). */
export async function loadBrowserWorld(directory: URL, signal?: AbortSignal): Promise<World> {
  const manifest = parseManifest(await (await response(directory, 'manifest.json', signal)).text());
  const layers = await Promise.all(Object.entries(manifest.layers).map(async ([name, layer]) => {
    return [name, await verifiedAsset(directory, layer.file, layer, layer.encoding !== 'json', signal)] as const;
  }));
  return decodeWorld(manifest, new Map(layers));
}

async function response(directory: URL, file: string, signal?: AbortSignal): Promise<Response> {
  const result = await fetch(new URL(file, directory), { signal });
  if (!result.ok) throw new Error(`World asset ${file}: HTTP ${result.status}`);
  return result;
}

async function verifiedAsset(
  directory: URL, file: string, descriptor: { bytes: number; sha256: string; storedBytes: number },
  gzip: boolean, signal?: AbortSignal,
): Promise<Uint8Array> {
  const body = await (await response(directory, file, signal)).arrayBuffer();
  let content: ArrayBuffer;
  if (!gzip) {
    if (body.byteLength !== descriptor.storedBytes) throw new Error(`Stored size mismatch: ${file}`);
    content = body;
  } else {
    const head = new Uint8Array(body, 0, Math.min(2, body.byteLength));
    const isGzip = head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
    if (body.byteLength === descriptor.storedBytes && (body.byteLength !== descriptor.bytes || isGzip)) {
      content = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    } else if (body.byteLength === descriptor.bytes) {
      content = body;
    } else {
      throw new Error(`Stored size mismatch: ${file}`);
    }
  }
  if (content.byteLength !== descriptor.bytes) throw new Error(`Decoded size mismatch: ${file}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
  const sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (sha256 !== descriptor.sha256) throw new Error(`Content mismatch: ${file}`);
  return new Uint8Array(content);
}

export async function loadBrowserFineIndex(directory: URL, signal?: AbortSignal): Promise<FineIndex> {
  const manifest = parseManifest(await (await response(directory, 'manifest.json', signal)).text());
  const { fine } = manifest;
  if (!fine) throw new Error('World has no fine coast');
  const bytes = await verifiedAsset(directory, fine.file, { ...fine, storedBytes: fine.bytes }, false, signal);
  return parseFineIndex(new TextDecoder().decode(bytes));
}

export async function loadBrowserFineTile(directory: URL, index: FineIndex, id: string, signal?: AbortSignal) {
  const tile = index.tiles[id];
  const bytes = tile?.file ? await verifiedAsset(directory, `fine/${tile.file}`, {
    bytes: tile.bytes!, sha256: tile.sha256!, storedBytes: tile.storedBytes!,
  }, true, signal) : undefined;
  return decodeFineTile(index, id, bytes);
}

/** Just the land/sea mask and the relief bands (about 280 KB stored), for drawing a flat chart. */
export async function loadBrowserChart(directory: URL, signal?: AbortSignal): Promise<Pick<World, 'grid' | 'mask' | 'relief'>> {
  const { grid, layers } = parseManifest(await (await response(directory, 'manifest.json', signal)).text());
  const [mask, relief] = await Promise.all(['mask', 'relief'].map((name) => verifiedAsset(directory, layers[name].file, layers[name], true, signal)));
  if (mask.length !== grid.width * grid.height || relief.length !== mask.length) throw new Error('Invalid chart layers');
  return { grid, mask, relief };
}
