// Lit cutout sprites (characters + billboard props). A plane mesh with a lit Lambert
// material, alphaTest, nearest-filtered map, yaw-only billboarding, and depth/distance
// materials sharing the alpha so shadows are the figure's silhouette.
import * as THREE from 'three';
import { TEXELS_PER_UNIT, toTexture } from './art/pixel';
import { DIR_ROWS, FRAME_H, FRAME_W, SHEET_COLS, SHEET_ROWS, makeSailorSheet } from './art/placeholderCharacter';
import type { Facing } from './port/layout';
import { stepMove, type Walkable } from './port/walk.ts';
import { advanceWalkPhase, frameUV, normalizeSheetMeta, planeRect, validSpriteName, walkColumn, type SheetMeta } from './spriteSheet.ts';

export interface SpriteSheet extends SheetMeta {
  texture: THREE.Texture;
  /** 'procedural' = the placeholder sailor; 'file' = loaded from public/sprites/<name>.json */
  source: 'procedural' | 'file';
  name: string;
}

/**
 * Plane spanning x in [left, left + w], y in [bottom, bottom + h] (feet at y=0 when bottom is minus
 * the sheet's baseline gutter), with normals bent outward/upward so it shades like a rounded figure.
 */
function cutoutGeometry(w: number, h: number, left = -w / 2, bottom = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  g.translate(left + w / 2, bottom + h / 2, 0);
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const cx = left + w / 2;
  for (let i = 0; i < n.count; i++) {
    const side = Math.sign(p.getX(i) - cx);
    v.set(side * 0.45, 0.45, 0.77).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox();
  return g;
}

export function createCutout(map: THREE.Texture, w: number, h: number, left?: number, bottom?: number): THREE.Mesh {
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(cutoutGeometry(w, h, left, bottom), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Silhouette shadows. three copies map/alphaTest from the main material onto these at
  // shadow time as well, so frame changes (texture offset) stay in sync.
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  return mesh;
}

/** The hero used when the URL names none. */
export const DEFAULT_HERO = 'qsir';
/** `?hero=` value that selects the procedural placeholder sailor. */
export const PROCEDURAL_HERO = 'sailor';

/**
 * Loads `<base><name>.json` (+ the image it names, relative to the JSON) as a sprite sheet.
 * `name` = PROCEDURAL_HERO, an invalid name, or a missing/invalid sheet -> the procedural sailor
 * (with a console warning for the last two). The dev server answers missing files with index.html,
 * so the content-type is checked rather than the status.
 */
export async function loadHeroSheet(name: string = DEFAULT_HERO, base = '/sprites/'): Promise<SpriteSheet> {
  if (name === PROCEDURAL_HERO) return proceduralSheet('hero');
  if (!validSpriteName(name)) {
    console.warn(`hero sheet name "${name}" is not a valid sprite id; using the procedural sailor`);
    return proceduralSheet('hero');
  }
  try {
    const url = new URL(`${base}${name}.json`, location.href);
    const res = await fetch(url, { cache: 'no-store' });
    const ct = res.headers.get('content-type') ?? '';
    if (!res.ok || !ct.includes('json')) throw new Error(`${url.pathname} not found`);
    const raw = (await res.json()) as Record<string, unknown>;
    const meta = normalizeSheetMeta(raw, { frameW: FRAME_W, frameH: FRAME_H, cols: SHEET_COLS, rows: SHEET_ROWS, texelsPerUnit: TEXELS_PER_UNIT, fps: 8 });
    const img = new URL(typeof raw.image === 'string' ? raw.image : `${name}.png`, url);
    const tex = await new THREE.TextureLoader().loadAsync(img.href);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const iw = (tex.image as { width: number }).width;
    const ih = (tex.image as { height: number }).height;
    if (iw !== meta.cols * meta.frameW || ih !== meta.rows * meta.frameH)
      throw new Error(`${img.pathname} is ${iw}x${ih}, metadata says ${meta.cols}x${meta.frameW} by ${meta.rows}x${meta.frameH}`);
    return { ...meta, texture: tex, source: 'file', name };
  } catch (e) {
    console.warn(`hero sheet "${name}" could not be loaded (${e instanceof Error ? e.message : String(e)}); using the procedural sailor`);
    return proceduralSheet('hero');
  }
}

const sheetCache = new Map<string, SpriteSheet>();

/** Procedural sheet for a palette; cached, so its texture is shared and never needs disposing. */
export function proceduralSheet(palette: string): SpriteSheet {
  let s = sheetCache.get(palette);
  if (!s) sheetCache.set(palette, (s = makeProceduralSheet(palette)));
  return s;
}

function makeProceduralSheet(palette: string): SpriteSheet {
  return {
    texture: toTexture(makeSailorSheet(palette)),
    cols: SHEET_COLS,
    rows: SHEET_ROWS,
    frameW: FRAME_W,
    frameH: FRAME_H,
    dirRows: { ...DIR_ROWS },
    walk: { down: [0, 1, 2, 3], left: [0, 1, 2, 3], right: [0, 1, 2, 3], up: [0, 1, 2, 3] },
    idle: { down: 0, left: 0, right: 0, up: 0 },
    fps: { down: 7, left: 7, right: 7, up: 7 },
    stride: null,
    texelsPerUnit: TEXELS_PER_UNIT,
    baseline: 0,
    anchorX: FRAME_W / 2,
    source: 'procedural',
    name: palette === 'hero' ? PROCEDURAL_HERO : `sailor:${palette}`,
  };
}

export class Character {
  readonly mesh: THREE.Mesh;
  readonly pos = new THREE.Vector3();
  /** world facing ('down' = +z); the sprite row is chosen relative to the camera yaw */
  facing: Facing = 'down';
  moving = false;
  /**
   * Debug/look-test: freeze the sprite on a column (and optionally a screen-facing row) regardless
   * of movement, so captures are repeatable. null = normal animation.
   */
  pose: { col: number; facing?: Facing } | null = null;
  private tex: THREE.Texture;
  /** 0..1 through the current facing's walk list */
  private walkPhase = 0;
  private lastX = NaN;
  private lastZ = NaN;
  readonly radius = 0.3;
  /** plane size in world units */
  readonly width: number;
  readonly height: number;

  constructor(readonly sheet: SpriteSheet) {
    this.tex = sheet.texture.clone(); // shares the image; own offset/repeat per character
    const r = planeRect(sheet);
    this.width = r.width;
    this.height = r.height;
    this.mesh = createCutout(this.tex, r.width, r.height, r.left, r.bottom);
    this.setFrame(sheet.idle.down, sheet.dirRows.down);
  }

  /** texels per world unit of this character's sprite (the environment uses TEXELS_PER_UNIT) */
  get texelsPerUnit(): number {
    return this.sheet.texelsPerUnit;
  }

  /** 0..1 through the walk cycle (two footfalls per cycle); footstep sounds follow it */
  get stepPhase(): number {
    return this.walkPhase;
  }

  private setFrame(col: number, row: number) {
    const uv = frameUV(col, row, this.sheet.cols, this.sheet.rows);
    this.tex.repeat.set(uv.repeatX, uv.repeatY);
    this.tex.offset.set(uv.offsetX, uv.offsetY);
  }

  update(dt: number, cameraYaw: number): void {
    const f = screenFacing(this.facing, cameraYaw);
    const dist = Number.isNaN(this.lastX) ? 0 : Math.hypot(this.pos.x - this.lastX, this.pos.z - this.lastZ);
    this.lastX = this.pos.x;
    this.lastZ = this.pos.z;
    // teleports / blocked steps: a jump of more than a stride never drives the cycle
    const step = dist > 1 ? 0 : dist;
    this.walkPhase = this.moving ? advanceWalkPhase(this.sheet, f, this.walkPhase, dt, step) : 0;
    const col = this.pose ? this.pose.col : walkColumn(this.sheet, f, this.moving, this.walkPhase);
    this.setFrame(col, this.sheet.dirRows[this.pose?.facing ?? f]);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = cameraYaw;
  }

  /** Frees this character's GPU resources (geometry, materials, its texture clone; the sheet image is shared). */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.customDistanceMaterial?.dispose();
    this.tex.dispose();
  }
}

export type { Walkable } from './port/walk.ts';

/** Moves a character by (dx, dz) with collision against the walk map and other bodies (see stepMove). */
/** Something with a body that blocks movement (a Character, or a standing crowd member). */
export interface BodyLike {
  readonly pos: { readonly x: number; readonly y: number; readonly z: number };
  readonly radius: number;
}

export function moveCharacter(ch: Character, dx: number, dz: number, world: Walkable, others: readonly BodyLike[]): void {
  const bodies = others.filter((o) => o !== ch).map((o) => ({ x: o.pos.x, y: o.pos.y, z: o.pos.z, radius: o.radius }));
  const p = stepMove({ x: ch.pos.x, y: ch.pos.y, z: ch.pos.z, radius: ch.radius }, dx, dz, world, bodies);
  ch.pos.set(p.x, p.y, p.z);
}

/** World facing of a ground direction ('down' = +z, toward the camera at yaw 0). */
export function worldFacing(dx: number, dz: number): Facing {
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
}

/** The sprite row to show for a world facing seen from a camera at the given yaw. */
export function screenFacing(f: Facing, cameraYaw: number): Facing {
  if (Math.abs(cameraYaw) < 1e-6) return f;
  const [wx, wz] = f === 'right' ? [1, 0] : f === 'left' ? [-1, 0] : f === 'down' ? [0, 1] : [0, -1];
  // camera right = (cos y, 0, -sin y); camera "toward viewer" = (sin y, 0, cos y)
  const sx = wx * Math.cos(cameraYaw) - wz * Math.sin(cameraYaw);
  const sd = wx * Math.sin(cameraYaw) + wz * Math.cos(cameraYaw);
  return Math.abs(sx) > Math.abs(sd) ? (sx > 0 ? 'right' : 'left') : sd > 0 ? 'down' : 'up';
}
