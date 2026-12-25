// 单看大地图用的页面：/sea.html?lon=&lat=&d=距离&t=day&dpr=清晰度&ships=笛形船,桨帆船
import * as THREE from 'three';
import { makeArt } from '../../art/placeholder.ts';
import { Post } from '../../render/post.ts';
import { 大海图 } from './海图.ts';
import type { 船种 } from './路船.ts';

const q = new URLSearchParams(location.search), 数 = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('app') as HTMLCanvasElement, antialias: false });
const 密度 = 数('dpr', Math.min(2, devicePixelRatio || 1)); r.setPixelRatio(密度); r.setSize(innerWidth, innerHeight, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
const post = new Post(r); post.setSize(innerWidth, innerHeight, 密度);
const 图 = new 大海图(makeArt(), r, post, '福船');
const 处: [number, number] = [数('lon', 118.95), 数('lat', 24.45)];
图.望 = 数('d', 40) / 40;
图.光.setTime((q.get('t') ?? 'day') as 'day', true);
const 要看 = q.get('ships')?.split(',') as 船种[] | undefined;
if (要看) 要看.forEach((种, i) => 图.加路船(种, 处[0] + ((i % 3) - 1) * 0.95, 处[1] + (i < 3 ? 0.5 : -0.5), 数('sh', 1.9 + i * 0.1), 0));
else { 图.加路船('戎克', 处[0] + 0.9, 处[1] + 0.45, 0.9); 图.加路船('大帆船', 处[0] - 0.75, 处[1] - 0.7, 1.2); 图.加路船('舢板', 处[0] - 0.45, 处[1] + 0.12, 2); 图.加路船('阿拉伯帆船', 处[0] + 1.0, 处[1] - 0.6, 4.4); }
await 图.备好(处);
let 前 = performance.now();
const 帧 = (dt: number) => 图.画(dt, 处, 数('h', 0.9), 0.7);
addEventListener('resize', () => { r.setSize(innerWidth, innerHeight, false); post.setSize(innerWidth, innerHeight, 密度); 图.尺寸(innerWidth, innerHeight); });
const 环 = (t: number) => { 帧(Math.min(0.1, (t - 前) / 1000)); 前 = t; requestAnimationFrame(环); };
图.时 = 数('time', 12); 帧(0.016); requestAnimationFrame(环);
Object.assign(window, { 图, 帧, 处 });
