// Undo/redo history of immutable layouts (pure: no DOM / three.js; unit-tested under node).
// Every user action is one entry; consecutive commits with the same coalesce key inside a short
// window (arrow-key nudges, stepper clicks, typing in a field) merge into one entry.
import type { PortLayout } from '../port/layout.ts';

export interface HistoryEntry {
  layout: PortLayout;
  label: string;
}

export const HISTORY_LIMIT = 200;
export const COALESCE_MS = 1200;

export class History {
  private entries: HistoryEntry[];
  private index = 0;
  private lastKey: string | null = null;
  private lastTime = -Infinity;
  private limit: number;
  private now: () => number;

  constructor(initial: PortLayout, limit = HISTORY_LIMIT, now: () => number = () => Date.now()) {
    this.entries = [{ layout: initial, label: '打开' }];
    this.limit = limit;
    this.now = now;
  }

  get current(): PortLayout {
    return this.entries[this.index].layout;
  }
  get canUndo(): boolean {
    return this.index > 0;
  }
  get canRedo(): boolean {
    return this.index < this.entries.length - 1;
  }
  /** label of the step undo would revert / redo would re-apply */
  get undoLabel(): string | null {
    return this.canUndo ? this.entries[this.index].label : null;
  }
  get redoLabel(): string | null {
    return this.canRedo ? this.entries[this.index + 1].label : null;
  }
  get size(): number {
    return this.entries.length;
  }

  /**
   * Record a new state. Drops the redo branch. With `coalesceKey`, a commit that follows a
   * commit with the same key within COALESCE_MS replaces it instead of adding a step.
   * Returns the stored layout (rows shared with the previous state where unchanged).
   */
  commit(layout: PortLayout, label: string, coalesceKey?: string): PortLayout {
    if (layout === this.current) return layout;
    const t = this.now();
    const merge = coalesceKey !== undefined && coalesceKey === this.lastKey && t - this.lastTime < COALESCE_MS && !this.canRedo && this.index > 0;
    const shared = shareRows(this.current, layout);
    this.entries.length = this.index + 1;
    if (merge) this.entries[this.index] = { layout: shared, label };
    else {
      this.entries.push({ layout: shared, label });
      this.index++;
      if (this.entries.length > this.limit) {
        const drop = this.entries.length - this.limit;
        this.entries.splice(0, drop);
        this.index -= drop;
      }
    }
    this.lastKey = coalesceKey ?? null;
    this.lastTime = t;
    return shared;
  }

  /** Ends any coalescing run (e.g. after selection changes). */
  breakCoalescing(): void {
    this.lastKey = null;
  }

  undo(): PortLayout | null {
    if (!this.canUndo) return null;
    this.index--;
    this.lastKey = null;
    return this.current;
  }

  redo(): PortLayout | null {
    if (!this.canRedo) return null;
    this.index++;
    this.lastKey = null;
    return this.current;
  }

  /** Forget everything and start from `layout`. */
  reset(layout: PortLayout, label = '打开'): void {
    this.entries = [{ layout, label }];
    this.index = 0;
    this.lastKey = null;
  }
}

const sameRow = <T>(a: readonly T[] | undefined, b: readonly T[]): boolean => {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/**
 * Structural sharing for grid rows: rows of `next` equal to the same row of `prev` are replaced
 * by prev's array (layouts are treated as immutable), so 200 history steps of a 256x256 map cost
 * little more than the rows that actually changed. Returns `next` (mutated in place).
 */
export function shareRows(prev: PortLayout, next: PortLayout): PortLayout {
  if (prev.width !== next.width || prev.depth !== next.depth) return next;
  for (const k of ['ground', 'levels', 'elevation'] as const) {
    const a = prev[k] as unknown[][];
    const b = next[k] as unknown[][];
    for (let z = 0; z < b.length; z++) if (b[z] !== a[z] && sameRow(a[z], b[z])) b[z] = a[z];
  }
  return next;
}
