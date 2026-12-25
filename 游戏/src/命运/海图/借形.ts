// 同一个形状要用几百回时，顶点只留一份，大家共用；各自只加自己那几列（种在哪、什么颜色）。
// 整份抄（clone）的话，装一块海图要抄几百份、再往显卡传几百份，画面会顿一下。
import * as THREE from 'three';

export function 借形(原: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); for (const k in 原.attributes) g.setAttribute(k, 原.attributes[k]);
  g.setIndex(原.index); if (!原.boundingSphere) 原.computeBoundingSphere(); g.boundingSphere = 原.boundingSphere!.clone();
  g.userData.借来 = Object.keys(原.attributes); return g;
}
/** 用完了：先把借来的还回去，再扔自己的。不还就扔，会把别人还在用的顶点一起扔掉 */
export function 还形(g: THREE.BufferGeometry): void { for (const k of (g.userData.借来 ?? []) as string[]) g.deleteAttribute(k); if (g.userData.借来) g.setIndex(null); g.dispose(); }
