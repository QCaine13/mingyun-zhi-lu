// 立体的小山：六种山形，墨线勾边，按气候带上色，够高就积雪。
import * as THREE from 'three';
import { FINE_PER_UNIT, hash2 } from '../../sea/coords.ts';
import { 受云影 } from './云影.ts';

const 环 = 8, 瓣 = 18;
/** 一座半径 1、高 1 的山。棱脊从山顶放射下来，边缘贴地 */
function 山形(样: number): THREE.BufferGeometry {
  const r = (k: number) => hash2(样, k, 91), 脊 = 4 + (样 % 3), 相 = r(1) * 6.28, 偏 = [(r(2) - 0.5) * 0.3, (r(3) - 0.5) * 0.24];
  const 点 = (i: number, j: number): THREE.Vector3 => {
    if (i === 0) return new THREE.Vector3(偏[0], 1, 偏[1]);
    const t = i / 环, a = ((j % 瓣) / 瓣) * Math.PI * 2, 棱 = Math.pow(Math.abs(Math.cos((a * 脊) / 2 + 相 + t * 0.7)), 0.8);
    const 抖 = (hash2(样 * 100 + (j % 瓣), i, 92) - 0.5);
    let y = Math.pow(1 - t, 0.98) * (0.6 + 0.4 * 棱) + 抖 * 0.1 * (1 - t);
    const 副 = [Math.cos(相 * 2) * 0.46, Math.sin(相 * 2) * 0.4]; // 旁边再有个矮峰
    const R = t * (0.84 + 0.16 * 棱), x = Math.cos(a) * R + 偏[0] * (1 - t), z = Math.sin(a) * R + 偏[1] * (1 - t);
    y = Math.max(y, 0.62 - Math.hypot(x - 副[0], z - 副[1]) * 1.5);
    return new THREE.Vector3(x, i === 环 ? -0.06 : Math.max(0.03, y), z);
  };
  const pos: number[] = [], nor: number[] = [], n = new THREE.Vector3(), u = new THREE.Vector3();
  const 三 = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => { n.subVectors(b, a).cross(u.subVectors(c, a)).normalize(); for (const q of [a, b, c]) { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); } };
  for (let i = 0; i < 环; i++) for (let j = 0; j < 瓣; j++) {
    const a = 点(i, j), b = 点(i + 1, j), c = 点(i + 1, j + 1), d = 点(i, j + 1);
    if (i === 0) 三(a, c, b); else { 三(a, d, b); 三(d, c, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
export const 山形们 = Array.from({ length: 6 }, (_, i) => 山形(i));

// 每个气候带：山脚的绿、山腰的石、积雪线（世界高度，越大越难见雪）
const 山色: [string, string, number][] = [
  ['#2f6634', '#5f7462', 2.2], ['#4c7b37', '#6f8476', 1.9], ['#55793f', '#7f7f7a', 1.6], ['#989953', '#a0917a', 1.7], ['#a08f40', '#94704e', 2.0],
  ['#c08e54', '#a8754a', 1.9], ['#87914a', '#94866c', 1.5], ['#3f6650', '#6f7478', 0.85], ['#7d7f68', '#83858a', 0.6], ['#c9d3dc', '#8f9aa8', 0.15],
];
const 质 = new THREE.MeshLambertMaterial({ color: '#ffffff' });
质.name = '海图:山';
质.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iFoot; attribute vec3 iRock; attribute float iSnow; varying vec3 vFoot; varying vec3 vRock; varying float vSnow; varying vec3 vM; varying float vRel;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoot = iFoot; vRock = iRock; vSnow = iSnow; vRel = position.y; vM = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFoot; varying vec3 vRock; varying float vSnow; varying vec3 vM; varying float vRel;
float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
    .replace('#include <map_fragment>', `
  vec3 q = floor(vM * ${FINE_PER_UNIT * 1.6}.0);
  float n1 = mh(q.xz + q.y * 7.0), n2 = mh(floor(q.xz / 3.0) + floor(q.y / 2.0) * 3.0);
  float up = vRel + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.2;
  vec3 c = mix(vFoot, vRock, step(0.5, up));
  c *= 0.9 + 0.2 * n2; c *= mod(q.y, 4.0) < 1.0 ? 0.9 : 1.0;
  if (vRel < 0.13 && n1 * 0.13 > vRel + 0.015) discard; // 山脚星星点点地化进地面
  float snow = step(vSnow, vM.y + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.22);
  c = mix(c, vec3(0.93, 0.96, 1.0) * (0.94 + 0.06 * n1), snow);
  diffuseColor.rgb = c;`);
};
受云影(质);
const 边质 = new THREE.MeshBasicMaterial({ color: '#1d1a1a', side: THREE.BackSide });
边质.name = '海图:山墨线';
边质.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
  vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
  mvPosition.xyz += normalize(vec3(transformed.x, 0.55, transformed.z)) * 0.022;
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`);
};

/** 一小块地方的山（一种山形一个实例网格） */
export function 造山(料: number[]): THREE.Object3D[] {
  const 出: THREE.Object3D[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), 上 = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (let 样 = 0; 样 < 6; 样++) {
    const 序: number[] = [];
    for (let i = 0; i < 料.length; i += 8) if (料[i + 6] === 样) 序.push(i);
    if (!序.length) continue;
    const n = 序.length, 脚 = new Float32Array(n * 3), 石 = new Float32Array(n * 3), 雪 = new Float32Array(n);
    const g = 山形们[样].clone(), 网 = new THREE.InstancedMesh(g, 质, n);
    序.forEach((i, k) => {
      const [x, y, z, 宽, 高, 转, , 带] = 料.slice(i, i + 8);
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(上, 转), new THREE.Vector3(宽, 高, 宽 * 0.86));
      网.setMatrixAt(k, m);
      const [f, r, s] = 山色[带], 变 = (hash2(i, 样, 93) - 0.5) * 0.08;
      c.set(f).offsetHSL(变 * 0.4, 0, 变); c.toArray(脚, k * 3); c.set(r).offsetHSL(0, 0, 变); c.toArray(石, k * 3); 雪[k] = s;
    });
    g.setAttribute('iFoot', new THREE.InstancedBufferAttribute(脚, 3)); g.setAttribute('iRock', new THREE.InstancedBufferAttribute(石, 3)); g.setAttribute('iSnow', new THREE.InstancedBufferAttribute(雪, 1));
    网.castShadow = 网.receiveShadow = true; 网.computeBoundingSphere();
    const 边 = new THREE.InstancedMesh(g, 边质, n); 边.instanceMatrix = 网.instanceMatrix; 边.boundingSphere = 网.boundingSphere;
    出.push(网, 边);
  }
  return 出;
}
