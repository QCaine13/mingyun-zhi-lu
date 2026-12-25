// 后台线程：一块一块地算海图，画面不会卡住。
import { loadBrowserFineIndex, loadBrowserFineTile, loadBrowserWorld } from '../../world/browser.ts';
import type { FineTile } from '../../world/fine.ts';
import { 算地 } from './地.ts';

const 工 = self as unknown as { onmessage: ((e: MessageEvent<{ 地址: string; 块: string }>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
let 底: Promise<[Awaited<ReturnType<typeof loadBrowserWorld>>, Awaited<ReturnType<typeof loadBrowserFineIndex>>]> | null = null;
/** 细海岸线的图块：隔壁几块反复要用，留最近的二十来块 */
const 存 = new Map<string, Promise<FineTile>>();
function 取块(u: URL, idx: Awaited<ReturnType<typeof loadBrowserFineIndex>>, id: string): Promise<FineTile> {
  let p = 存.get(id); if (p) 存.delete(id); else { p = loadBrowserFineTile(u, idx, id); p.catch(() => 存.delete(id)); }
  存.set(id, p); if (存.size > 24) 存.delete(存.keys().next().value!); return p;
}
工.onmessage = async ({ data: { 地址, 块 } }) => {
  try {
    const u = new URL(地址);
    const [world, idx] = await (底 ??= Promise.all([loadBrowserWorld(u), loadBrowserFineIndex(u)]));
    const [tx, ty] = 块.split('-').map(Number), 邻 = new Map<string, FineTile>();
    const [本] = await Promise.all([取块(u, idx, 块), ...[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map(async (dx) => { // 隔壁取不到也不要紧，照旧画
      if ((!dx && !dy) || ty + dy < 0 || ty + dy > 17) return; const f = await 取块(u, idx, `${(tx + dx + 36) % 36}-${ty + dy}`).catch(() => undefined); if (f) 邻.set(`${dx},${dy}`, f);
    }))]);
    const 料 = 算地(world, 本, (dx, dy) => 邻.get(`${dx},${dy}`));
    工.postMessage({ 块, 料 }, [料.kind.buffer, 料.level.buffer, 料.tex.buffer, 料.岸图.buffer, 料.高.buffer, 料.depth.buffer, 料.山.buffer, 料.树.buffer, 料.兽.buffer, ...料.blocks.flatMap((b) => [b.面.pos.buffer, b.面.nor.buffer, b.面.idx.buffer])] as Transferable[]);
  } catch (e) { 工.postMessage({ 块, 错: String(e) }); }
};
