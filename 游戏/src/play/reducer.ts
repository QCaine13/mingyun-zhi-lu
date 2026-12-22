import type { PlayState } from './playerState.ts';

export type PlayActionResult = { ok: true; message: string } | { ok: false; reason: string };
export type PlayReduction = { ok: true; message: string; state: PlayState } | { ok: false; reason: string };

export function addLog(state: PlayState, day: number, text: string): void {
  state.log.push({ day: Math.floor(day), text });
  if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
}

/** New commands return an independent state on success. Wave 2 callers keep their in-place API. */
export function reducePlay(
  state: PlayState,
  message: string,
  update: (next: PlayState) => void,
  day?: number,
): PlayReduction {
  const next = structuredClone(state);
  update(next);
  if (day !== undefined) addLog(next, day, message);
  return { ok: true, message, state: next };
}
