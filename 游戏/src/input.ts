// Keyboard + wheel input.

/**
 * Key name from the physical key (`e.code`), so letters and digits still work while an input
 * method is composing (where `e.key` is "Process") or on non-QWERTY layouts.
 */
export function keyName(e: KeyboardEvent): string {
  const c = e.code;
  if (c.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad') && c.length === 7) return c.slice(6);
  if (c) return c.toLowerCase();
  return e.key.toLowerCase();
}

/** true while the user types into a form field / editable element (the game ignores those keys). */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

export class Input {
  /** false: ignore keys + wheel (e.g. while a modal editor panel has focus) */
  enabled = true;
  private down = new Set<string>();
  private handlers = new Map<string, () => void>();
  wheelHandler: ((dy: number) => void) | null = null;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (!this.enabled || isTypingTarget(e.target)) return;
      const k = keyName(e);
      if (!e.repeat) this.handlers.get(k)?.();
      this.down.add(k);
      if (k.startsWith('arrow') || k === 'space') e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.down.delete(keyName(e)));
    target.addEventListener('blur', () => this.down.clear());
    target.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled || (e.target as HTMLElement | null)?.id !== 'app') return;
        e.preventDefault();
        // a trackpad pinch arrives as ctrl+wheel with tiny deltas
        this.wheelHandler?.(e.ctrlKey ? Math.max(-120, Math.min(120, e.deltaY * 8)) : e.deltaY);
      },
      { passive: false },
    );
  }

  on(key: string, fn: () => void): void {
    this.handlers.set(key.toLowerCase(), fn);
  }

  /** pointer walking (finger or mouse held on the canvas): a direction, or null */
  stick: { x: number; y: number } | null = null;

  /** x = right, y = forward, each in [-1, 1] */
  axis(): { x: number; y: number } {
    const k = (a: string, b: string) => this.down.has(a) || this.down.has(b);
    const x = (k('d', 'arrowright') ? 1 : 0) - (k('a', 'arrowleft') ? 1 : 0);
    const y = (k('w', 'arrowup') ? 1 : 0) - (k('s', 'arrowdown') ? 1 : 0);
    return x || y || !this.stick ? { x, y } : this.stick;
  }
}
