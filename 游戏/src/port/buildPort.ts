// Layout -> scene. Every mesh in the port is generated from the layout data; nothing is
// hand-placed. Static geometry is merged per material. The work is split across
// src/port/build/*: ground (incl. land edges), props, the shared building pipeline (common.ts)
// and one module per regional style (build/styles/*).
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import { TREE_ATLAS_H, TREE_ATLAS_W, TREE_RECTS } from '../art/trees';
import { TREE2_ATLAS_H, TREE2_ATLAS_W, TREE2_RECTS } from '../art/trees2';
import { runBuilding } from './build/common';
import { SEABED, buildGround, buildStairs, edgeLookups, scatterWildTrees } from './build/ground';
import { type MatKey, Materials } from './build/materials';
import { buildProp } from './build/props';
import { buildPropFromDef } from './build/propDef';
import { Fleet, buildShip } from './build/ships';
import { ownFlag, portKit, styleKit } from './build/styles';
import { type PortCtx, WHITE } from './build/types';
import { ANIM_SUFFIX, Kit, type Tint } from './kit';
import { OcclusionFade } from '../render/occlusion';
import { type AnimUniforms, animatedShadowMaterials } from '../render/animation';
import { ParticlePool } from '../render/particles';
import { isBoatProp, propFootprint, type CellProp, type PortLayout } from './layout';
import { propInfo } from './styles';
// registers the definition files (src/content/props) before any port is parsed: keep this import
import '../props/bundled';
import { propDef } from '../props/registry';
import { resolvePlacement } from '../props/placement';
import { makeWalkMap, type WalkMap } from './walk';

export { SEABED };
export const LANTERN_LIGHT_HEIGHT = 2.42;

export interface BuiltPort {
  group: THREE.Group;
  billboards: THREE.Mesh[];
  /**
   * All ships, as one Fleet group that animates every ship on its own phase (null if none).
   * Kept for the old single-boat contract: writes to its position/rotation are ignored.
   */
  boat: THREE.Object3D | null;
  /** each ship's group (children of `boat`), with userData.kind / triangles (additive) */
  boats: THREE.Object3D[];
  lanterns: THREE.Vector3[];
  /** materials whose emissiveIntensity follows time of day */
  windowMaterials: THREE.MeshLambertMaterial[];
  lanternMaterials: THREE.MeshLambertMaterial[];
  /** the same walk map the game uses (src/port/walk.ts makeWalkMap: prop `blocks` traits) */
  walk: WalkMap;
  triangles: number;
  /** occluder ids/boxes + the cut-away state of this port's materials (off unless a view enables it) */
  occlusion: OcclusionFade;
  /** simulation clock + wind uniforms of the animated parts and particles (PortView drives them) */
  anim: AnimUniforms;
  /** chimney smoke etc. (null: no emitters) */
  particles: ParticlePool | null;
  /** frees what is not reachable from the group's materials (the occlusion weight texture) */
  dispose(): void;
}

export function buildPort(L: PortLayout, art: ArtSet): BuiltPort {
  const mats = new Materials(art);
  const kit = new Kit();
  const W = L.width;
  const D = L.depth;
  const inGrid = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < D;
  const portStyle = portKit(L);
  const { cell, elev } = edgeLookups(L, portStyle.country);

  const buildingAt = new Int16Array(W * D).fill(-1);
  L.buildings.forEach((b, i) => {
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) buildingAt[z * W + x] = i;
  });
  // cell / rect props by every cell they occupy, for the builders' neighbour queries (wall joins etc.)
  const propIdx = new Int32Array(W * D).fill(-1);
  L.props.forEach((p, i) => {
    const f = propFootprint(p);
    if (f) for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) if (inGrid(x, z)) propIdx[z * W + x] = i;
  });

  const lanterns: THREE.Vector3[] = [];
  const P: PortCtx = {
    L,
    kit,
    mats,
    K: (m: MatKey, t: Tint = WHITE) => kit.tinted(m, t),
    inGrid,
    cell,
    elev,
    buildingAt: (x, z) => (inGrid(x, z) && buildingAt[z * W + x] >= 0 ? L.buildings[buildingAt[z * W + x]] : undefined),
    propAt: (x, z) => (inGrid(x, z) && propIdx[z * W + x] >= 0 ? (L.props[propIdx[z * W + x]] as CellProp) : undefined),
    lanterns,
    tree: (x, z, y, sprite, flip = false) => void kit.occluders.scope(() => {
      // tropical species live in a second atlas (art/trees2.ts) with its own material
      const second = !TREE_RECTS[sprite] && !!TREE2_RECTS[sprite];
      const r = second ? TREE2_RECTS[sprite] : TREE_RECTS[sprite];
      const AW = second ? TREE2_ATLAS_W : TREE_ATLAS_W;
      const AH = second ? TREE2_ATLAS_H : TREE_ATLAS_H;
      const w = r.w / 16;
      const h = r.h / 16;
      const u0 = r.x / AW;
      const u1 = (r.x + r.w) / AW;
      const v0 = 1 - (r.y + r.h) / AH;
      const v1 = 1 - r.y / AH;
      const [ua, ub] = flip ? [u1, u0] : [u0, u1];
      // crossed quads: one merged mesh for every tree that still reads from all four 90° camera yaws
      const T = kit.get(second ? 'trees2' : 'trees');
      const uv = [[ua, v0], [ub, v0], [ub, v1], [ua, v1]] as const;
      T.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], uv, [0, 0, 1]);
      T.quad([x, y, z + w / 2], [x, y, z - w / 2], [x, y + h, z - w / 2], [x, y + h, z + w / 2], uv, [1, 0, 0]);
    }),
    port: portStyle,
  };

  // the terrain is one occluder (id 1): a ledge in front of the player is cut by a height-field test
  const terrainId = kit.occluders.scope(() => {
    buildGround(P, (x, z) => inGrid(x, z) && buildingAt[z * W + x] >= 0);
    buildStairs(P);
  });
  // every building / prop / tree is one occluder (its own id + box) for the play-mode cut-away
  for (const b of L.buildings) {
    const flag = ownFlag(L.name, b.id);
    kit.occluders.scope(() => runBuilding(flag ? { ...P, ownFlag: flag, port: { ...portStyle, flag } } : P, b, b.style && b.style !== L.style ? styleKit(b.style) : portStyle));
  }

  const group = new THREE.Group();
  group.name = `port:${L.name}`;
  const fleet = new Fleet();
  fleet.name = 'fleet';
  for (const p of L.props) {
    if (isBoatProp(p)) {
      const id = kit.occluders.scope(() => {});
      const own = ownFlag(L.name, p.id);
      const ship = buildShip(p, portStyle.shipFlavor, mats, id, own ?? portStyle.shipFlag, !!own);
      ship.position.set(p.x, 0, p.z);
      if (p.heading === 'z') ship.rotation.y = Math.PI / 2;
      ship.userData.kind = p.kind;
      fleet.add(ship);
      // its box (world, padded for the bobbing) for the cut-away
      ship.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(ship).expandByScalar(0.15);
      kit.occluders.boxes.splice(id * 6, 6, bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z);
      continue;
    }
    // a type built from its definition's parts (the seam the kit artist fills in; a placeholder today)
    if (propInfo(p.type).builder !== `code:${p.type}`) {
      kit.occluders.scope(() => buildPropFromDef(P, propDef(p.type), resolvePlacement(L, p), p));
      continue;
    }
    // street lamps get no id, so they never fade: a post covers him for a step or two at most, and a
    // street of lamps blinking in and out as he walks by is worse than that
    if (p.type === 'lantern') {
      buildProp(P, p);
      continue;
    }
    // a tree prop opens its own scope inside P.tree; that nested id is the one that matters
    kit.occluders.scope(() => buildProp(P, p));
  }
  scatterWildTrees(P);
  if (fleet.ships.length) group.add(fleet);

  // ---------------- merge per material ----------------
  let triangles = 0;
  for (const [key, g] of kit.parts) {
    // animated geometry (kit.animated) is merged per material too, into its own mesh
    const animated = key.endsWith(ANIM_SUFFIX);
    const k = (animated ? key.slice(0, -ANIM_SUFFIX.length) : key) as MatKey;
    const mat = animated ? mats.getAnimated(k) : mats.get(k);
    const mesh = new THREE.Mesh(g.build(), mat);
    mesh.name = `kit:${key}`;
    mesh.castShadow = mats.casts(k);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    if (animated) {
      // shadows move with the part: sun (depth) and lantern (distance) programs share the displacement
      if (mesh.castShadow) {
        const sm = animatedShadowMaterials(mat, mats.anim);
        mesh.customDepthMaterial = sm.depth;
        mesh.customDistanceMaterial = sm.distance;
      }
    } else if (mats.isCutout(k) && mesh.castShadow) {
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
      mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
    }
    triangles += g.triangles;
    group.add(mesh);
  }

  const terrainHeight = (x: number, z: number) => {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    return cell(cx, cz) === 'water' ? SEABED : elev(cx, cz);
  };
  const occlusion = new OcclusionFade(mats.occlusion, kit.occluders.packed(), terrainId, terrainHeight);
  const particles = kit.emitters.length ? new ParticlePool(kit.emitters, mats.anim) : null;
  if (particles) group.add(particles.mesh);
  return {
    group,
    occlusion,
    anim: mats.anim,
    particles,
    dispose: () => {
      occlusion.dispose();
      particles?.dispose();
    },
    billboards: [],
    boat: fleet.ships.length ? fleet : null,
    boats: fleet.ships,
    lanterns,
    windowMaterials: mats.glowing('openLit'),
    lanternMaterials: mats.glowing('lanternGlass'),
    walk: makeWalkMap(L),
    triangles,
  };
}
