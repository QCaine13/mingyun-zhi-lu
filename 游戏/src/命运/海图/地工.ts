// 后台线程：一块一块地算海图，画面不会卡住。
import { loadBrowserFineIndex, loadBrowserFineTile, loadBrowserWorld } from '../../world/browser.ts';
import { 算地, type 面 } from './地.ts';

const 工 = self as unknown as { onmessage: ((e: MessageEvent<{ 地址: string; 块: string }>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
let 底: Promise<[Awaited<ReturnType<typeof loadBrowserWorld>>, Awaited<ReturnType<typeof loadBrowserFineIndex>>]> | null = null;
工.onmessage = async ({ data: { 地址, 块 } }) => {
  try {
    const u = new URL(地址);
    const [world, idx] = await (底 ??= Promise.all([loadBrowserWorld(u), loadBrowserFineIndex(u)]));
    const 料 = 算地(world, await loadBrowserFineTile(u, idx, 块));
    const 搬 = (m: 面) => [m.pos.buffer, m.nor.buffer, m.uv.buffer, m.col.buffer, m.idx.buffer, m.边.buffer] as Transferable[];
    工.postMessage({ 块, 料 }, [料.kind.buffer, 料.level.buffer, 料.tex.buffer, 料.shore.buffer, 料.depth.buffer, 料.山.buffer, 料.树.buffer, 料.兽.buffer, ...料.blocks.flatMap((b) => 搬(b.面)), ...(料.river ? 搬(料.river) : [])] as Transferable[]);
  } catch (e) { 工.postMessage({ 块, 错: String(e) }); }
};
