// Discovered navigation cells (proposal §3.7). Stored by 8×8-cell blocks (one degree at 1/8° cells), one
// 64-bit mask per block kept as two 32-bit words; only blocks with something seen exist. Saved as
// { "<west lon>,<south lat>": "<16 hex digits, bit (row*8 + column) of the block, row 0 = north>" }.
// Discovery only ever adds cells.
import { cellIndex, distanceNm, toCell, type Cell, type LonLat, type World } from '../world/index.ts';
import { SAIL_CONFIG } from './config.ts';
import { cellOf } from './nav.ts';

export const BLOCK_CELLS = 8;

export interface DiscoveredJson {
  /** Debug and check mode: everything counts as discovered. */
  all?: true;
  tiles: Record<string, string>;
}

export class Discovery {
  all = false;
  count = 0;
  private readonly blocks = new Map<number, Uint32Array>();
  private readonly blocksWide: number;
  private readonly world: World;

  constructor(world: World) {
    this.world = world;
    this.blocksWide = Math.ceil(world.grid.width / BLOCK_CELLS);
  }

  private split(cell: Cell): [key: number, word: number, bit: number] {
    const x = ((cell[0] % this.world.grid.width) + this.world.grid.width) % this.world.grid.width;
    const y = cell[1];
    const local = (y % BLOCK_CELLS) * BLOCK_CELLS + (x % BLOCK_CELLS);
    return [Math.floor(y / BLOCK_CELLS) * this.blocksWide + Math.floor(x / BLOCK_CELLS), local >> 5, local & 31];
  }

  has(cell: Cell): boolean {
    if (this.all) return true;
    if (cell[1] < 0 || cell[1] >= this.world.grid.height) return false;
    const [key, word, bit] = this.split(cell);
    const block = this.blocks.get(key);
    return !!block && ((block[word] >>> bit) & 1) === 1;
  }

  isKnown(at: LonLat): boolean {
    return this.has(cellOf(this.world, at));
  }

  /** Mark a cell seen; true when it was new. */
  add(cell: Cell): boolean {
    if (cell[1] < 0 || cell[1] >= this.world.grid.height) return false;
    const [key, word, bit] = this.split(cell);
    let block = this.blocks.get(key);
    if (!block) this.blocks.set(key, (block = new Uint32Array(2)));
    if ((block[word] >>> bit) & 1) return false;
    block[word] |= 1 << bit;
    this.count++;
    return true;
  }

  /**
   * Reveal what the ship sees from a cell: every cell within radiusCells, and land cells further by their
   * elevation bonus. Returns the newly seen cells (in a fixed scan order).
   */
  revealAround(center: Cell, radiusScale = 1): Cell[] {
    const { radiusCells, elevationBonusCells } = SAIL_CONFIG.discovery;
    const reach = (radiusCells + Math.max(...elevationBonusCells)) * radiusScale;
    const r = Math.ceil(reach);
    const fresh: Cell[] = [];
    const { width, height } = this.world.grid;
    for (let dy = -r; dy <= r; dy++) {
      const y = center[1] + dy;
      if (y < 0 || y >= height) continue;
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > reach) continue;
        const cell: Cell = [(((center[0] + dx) % width) + width) % width, y];
        const index = cellIndex(this.world.grid, cell);
        const limit = (radiusCells + (this.world.mask[index] === 0 ? elevationBonusCells[this.world.relief[index]] ?? 0 : 0)) * radiusScale;
        if (d <= limit && this.add(cell)) fresh.push(cell);
      }
    }
    return fresh;
  }

  /** Reveal every cell whose centre lies within radiusNm of a point (start-of-game knowledge). */
  revealRadius(at: LonLat, radiusNm: number): Cell[] {
    const { step, north, west, width } = this.world.grid;
    const c = toCell(this.world.grid, at);
    const rows = Math.ceil(radiusNm / 60 / step) + 1;
    const cols = Math.ceil(radiusNm / (60 * Math.max(0.05, Math.cos((at[1] * Math.PI) / 180))) / step) + 1;
    const fresh: Cell[] = [];
    for (let dy = -rows; dy <= rows; dy++) {
      const y = c[1] + dy;
      if (y < 0 || y >= this.world.grid.height) continue;
      for (let dx = -cols; dx <= cols; dx++) {
        const x = (((c[0] + dx) % width) + width) % width;
        const center: LonLat = [west + (x + 0.5) * step, north - (y + 0.5) * step];
        if (distanceNm(at, center) <= radiusNm && this.add([x, y])) fresh.push([x, y]);
      }
    }
    return fresh;
  }

  toJSON(): DiscoveredJson {
    const { west, north, step } = this.world.grid;
    const tiles: Record<string, string> = {};
    for (const key of [...this.blocks.keys()].sort((a, b) => a - b)) {
      const block = this.blocks.get(key)!;
      const bx = key % this.blocksWide;
      const by = Math.floor(key / this.blocksWide);
      const lon = Math.round(west + bx * BLOCK_CELLS * step);
      const lat = Math.round(north - (by + 1) * BLOCK_CELLS * step);
      tiles[`${lon},${lat}`] = block[1].toString(16).padStart(8, '0') + block[0].toString(16).padStart(8, '0');
    }
    return this.all ? { all: true, tiles } : { tiles };
  }

  static fromJSON(world: World, json: DiscoveredJson): Discovery {
    const d = new Discovery(world);
    d.all = json.all === true;
    const { west, north, step } = world.grid;
    for (const [name, hex] of Object.entries(json.tiles)) {
      const m = /^(-?\d+),(-?\d+)$/.exec(name);
      if (!m || !/^[0-9a-f]{16}$/.test(hex)) throw new Error(`Invalid discovered tile: ${name}`);
      const bx = Math.round((Number(m[1]) - west) / (BLOCK_CELLS * step));
      const by = Math.round((north - Number(m[2])) / (BLOCK_CELLS * step)) - 1;
      if (bx < 0 || bx >= d.blocksWide || by < 0 || by * BLOCK_CELLS >= world.grid.height) throw new Error(`Discovered tile outside the world: ${name}`);
      const block = new Uint32Array([Number.parseInt(hex.slice(8), 16), Number.parseInt(hex.slice(0, 8), 16)]);
      d.blocks.set(by * d.blocksWide + bx, block);
      for (const w of block) for (let v = w; v; v &= v - 1) d.count++;
    }
    return d;
  }
}
