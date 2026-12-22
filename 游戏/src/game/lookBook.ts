// Look book (debug): every NPC archetype x look side by side on a plain quay at the gameplay camera
// pitch and a chosen time of day - per row one look, columns = the 4 facings seen from the camera
// (down, left, right, up) x (idle, a walk frame). Real sheets (src/render/crowdArt.ts) and, for
// archetypes without one, the placeholder art. Rendered offscreen through the game's lighting and
// post chain; labels are painted on top. __lookTest.lookBook() returns the PNG.
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import type { NpcAgentView } from '../npc/sim.ts';
import { createPort } from '../port/ops';
import { npcArchetypes } from '../port/styles';
import { DioramaCamera } from '../render/camera';
import { loadCrowdSheets, loadedSheets } from '../render/crowdArt';
import type { LookBookPose } from '../render/crowd';
import type { TimeName } from '../render/lighting';
import { Post } from '../render/post';
import { PortView } from './portView';

const FACINGS = ['down', 'left', 'right', 'up'] as const;
const DX = 1.7;
const DZ = 2.6;

export async function renderLookBook(renderer: THREE.WebGLRenderer, art: ArtSet, opts: { time?: TimeName; width?: number; poses?: boolean } = {}): Promise<Blob> {
  await loadCrowdSheets();
  const sheets = loadedSheets();
  // rows: every real look, then every archetype without a sheet (placeholder)
  const rows: { label: string; archetype: string; kind: 'person' | 'animal'; look: number; real: boolean }[] = [];
  for (const a of npcArchetypes()) {
    const ls = sheets.filter((s) => s.archetype === a.id).sort((x, y) => x.look - y.look);
    // a look seed that picks look k: pickLook uses (seed >>> 8) % n
    if (ls.length) ls.forEach((s, k) => rows.push({ label: `${a.label} ${s.name}`, archetype: a.id, kind: a.kind, look: k << 8, real: true }));
    else rows.push({ label: `${a.label} ${a.id}（占位）`, archetype: a.id, kind: a.kind, look: 0, real: false });
  }
  const cols = FACINGS.length * 2;
  const W = Math.ceil(cols * DX + 6);
  const D = Math.ceil(rows.length * DZ + 6);
  const layout = createPort({ name: 'look-book', width: W, depth: D, ground: 'quay', level: 2 });
  const view = new PortView(art, layout);
  const post = new Post(renderer);
  const width = opts.width ?? 1600;
  try {
    view.lighting.setTime(opts.time ?? 'day', true);
    const y0 = view.walk.heightAt(2.5, 2.5) ?? 0.5;
    const agents: (NpcAgentView & LookBookPose)[] = [];
    // poses: the N4 stand-ins (work beat wind-up / strike, talking, sitting) instead of stand / walk
    const POSES: { facing: (typeof FACINGS)[number]; action: 'work' | 'talk' | 'sit'; phase: number }[] = [
      { facing: 'down', action: 'work', phase: 0.3 },
      { facing: 'down', action: 'work', phase: 0.62 },
      { facing: 'left', action: 'work', phase: 0.3 },
      { facing: 'left', action: 'work', phase: 0.62 },
      { facing: 'down', action: 'talk', phase: 0 },
      { facing: 'right', action: 'talk', phase: 0 },
      { facing: 'down', action: 'sit', phase: 0 },
      { facing: 'left', action: 'sit', phase: 0 },
    ];
    const cells = opts.poses
      ? POSES.map((p) => ({ facing: p.facing, pose: 'idle' as const, action: p.action, phase: p.phase }))
      : FACINGS.flatMap((f) => (['idle', 'walk'] as const).map((pose) => ({ facing: f, pose, action: 'stand' as const, phase: 0 })));
    rows.forEach((r, i) =>
      cells.forEach((c, jk) => {
        const id = `${r.archetype}-${i}-${jk}`;
        agents.push({
            id,
            source: 'npc',
            spawner: null,
            archetype: r.archetype as NpcAgentView['archetype'],
            kind: r.kind,
            palette: (['teal', 'ochre', 'plum', 'olive'] as const)[i % 4],
            look: r.look,
            x: 3 + jk * DX,
            y: y0,
            z: 3.5 + i * DZ,
            facing: c.facing,
            moving: c.pose === 'walk',
            speed: 1.4,
            action: r.kind === 'animal' && c.action !== 'stand' ? 'stand' : c.action,
            carrying: null,
            verb: null,
            present: true,
            fade: 1,
            lod: 'near',
            actionPhase: c.phase,
            lookAt: null,
            // a talker speaks when its id sorts first in its group ("~" sorts after every id)
            talkingTo: c.action === 'talk' ? ['~listener'] : [],
            spot: null,
            reaction: null,
            pose: c.pose,
          });
      }),
    );
    const height = Math.round(width * (D / W) * 0.75);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    post.setSize(width, height, 1);
    const cam = new DioramaCamera(width / height);
    cam.mode = 'free';
    cam.setZoomRange(4, 4000);
    cam.setPitch('game', true);
    cam.setYawSteps(0, true);
    const box = new THREE.Box3(new THREE.Vector3(1.5, y0, 1.5), new THREE.Vector3(3 + cols * DX, y0 + 2.4, 4.5 + rows.length * DZ));
    cam.frameBox(box, 0.02, true);
    cam.envOverride = 'auto';
    cam.snap();
    const focus = cam.target.clone();
    view.update(0, focus, cam);
    // simTime 0.18: inside the first talk turn, near the top of a nod
    view.crowd.update({ agents, simTime: opts.poses ? 0.18 : 0, cameraYaw: 0, hero: null });
    post.settings.dof = false;
    post.focus = -focus.clone().applyMatrix4(cam.camera.matrixWorldInverse).z;
    post.render(view.scene, cam.camera, view.lighting.state, null);
    // labels
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d')!;
    g.drawImage(renderer.domElement, 0, 0);
    g.font = `${Math.max(12, Math.round(width / 110))}px "PingFang SC", sans-serif`;
    g.textBaseline = 'middle';
    const v = new THREE.Vector3();
    rows.forEach((r, i) => {
      v.set(1.6, y0 + 1.0, 3.5 + i * DZ).project(cam.camera);
      const x = Math.max(4, (v.x * 0.5 + 0.5) * width - g.measureText(r.label).width - 6);
      const yy = (1 - (v.y * 0.5 + 0.5)) * height;
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(x - 4, yy - 10, g.measureText(r.label).width + 8, 20);
      g.fillStyle = r.real ? '#fff' : '#bbb';
      g.fillText(r.label, x, yy);
    });
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, 0, width, 22);
    g.fillStyle = '#fff';
    const head = opts.poses ? '每行一款：干活(朝下 蓄力/落下  朝左 蓄力/落下)  说话(朝下/朝右)  坐(朝下/朝左)' : '每行一款：朝下(站/走)  朝左(站/走)  朝右(站/走)  朝上(站/走)';
    g.fillText(`${head} · ${opts.time ?? 'day'} · 白字=正式精灵图，灰字=占位`, 8, 11);
    return await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob failed'))), 'image/png'));
  } finally {
    post.dispose();
    view.dispose();
  }
}
