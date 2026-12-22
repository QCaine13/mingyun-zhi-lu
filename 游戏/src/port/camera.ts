// Gameplay camera facts for node tools (MCP guide, npc:check, analysis reports) and the view-cell
// computation. Plain data + math: no three.js, node-importable. The browser camera
// (src/render/camera.ts) and the analysis pitch (src/port/analyze.ts CAMERA_PITCH_DEG) still hold
// their own copies of these numbers; tests/camera-view.test.ts keeps all three in step.

export const CAMERA_VIEW = {
  /** gameplay pitch below the horizon (deg) */
  pitchDeg: 38,
  /** editor / overview pitch (deg) */
  editPitchDeg: 60,
  /** vertical field of view (deg) */
  fovDeg: 24,
  /** gameplay distance from the target: default and zoom limits (world units) */
  defaultDistance: 27,
  minDistance: 15,
  maxDistance: 42,
  /** aspect of the standard screenshot / reference window (1280 x 800) */
  aspect: 1280 / 800,
  /** quarter-turn yaws the player can rotate to */
  yaws: [0, 90, 180, 270],
} as const;

/** Cells the gameplay camera sees across (screen width) and deep (on flat ground) at a camera distance. */
export function viewCells(distance: number = CAMERA_VIEW.defaultDistance, aspect: number = CAMERA_VIEW.aspect): { across: number; deep: number } {
  const h = 2 * distance * Math.tan((CAMERA_VIEW.fovDeg / 2) * (Math.PI / 180));
  return { across: Math.round(h * aspect), deep: Math.round(h / Math.sin((CAMERA_VIEW.pitchDeg * Math.PI) / 180)) };
}

/** The default gameplay view in cells (about 18 across x 19 deep). */
export const DEFAULT_VIEW_CELLS: { readonly across: number; readonly deep: number } = viewCells();
