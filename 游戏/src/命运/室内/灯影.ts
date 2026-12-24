// 屋里的光：天黑后底图压成月光色，每盏灯、每炉火各照亮自己那一圈，轻轻晃；白天有几粒浮尘
import { 取灯位, type 灯, type 灯类 } from './灯位.ts';
import type { 时辰型 } from './类型.ts';

const 宽 = 1280, 高 = 720;
const 半径: Record<灯类, number> = { 1: 120, 2: 230, 3: 380, 4: 220 };

/** 画里没有灯的屋子（船厂、棚子），夜里靠主角手上的火把照亮 */
const 火把: 灯 = { x: 0.3, y: 0.66, 类: 3 };

export class 灯影 {
  private readonly 层: HTMLCanvasElement[] = [];
  private 次 = 0;

  constructor(框: HTMLElement) {
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      c.width = 宽;
      c.height = 高;
      c.className = `灯层 晃${i}`;
      框.appendChild(c);
      this.层.push(c);
    }
    const 尘 = document.createElement('div');
    尘.className = '浮尘';
    for (let i = 0; i < 14; i++) {
      const 粒 = document.createElement('i');
      粒.style.cssText = `left:${8 + ((i * 37) % 86)}%;top:${18 + ((i * 53) % 60)}%;animation-duration:${11 + ((i * 7) % 9)}s;animation-delay:-${(i * 5) % 17}s`;
      尘.appendChild(粒);
    }
    框.appendChild(尘);
  }

  清(): void {
    this.次++;
    for (const c of this.层) c.getContext('2d')!.clearRect(0, 0, 宽, 高);
  }

  /** 白天不点灯；址是图片背景的原始路径，图元是已经在加载的那张图 */
  async 点(址: string, 图元: HTMLImageElement, 时辰: 时辰型): Promise<void> {
    this.清();
    if (时辰 === 'day') return;
    const 这次 = this.次;
    try {
      await 图元.decode();
    } catch {
      return;
    }
    if (这次 !== this.次) return;
    const 灯们 = 取灯位(址);
    const 举火 = !灯们.length;
    if (举火) 灯们.push(火把);
    // 灯少的屋子，每盏照得远些，不然一屋子漆黑
    const 远 = 举火 ? 2.1 : 灯们.length <= 2 ? 2.2 : 灯们.length <= 4 ? 1.5 : 1.1;
    const 罩 = document.createElement('canvas');
    罩.width = 宽 / 4;
    罩.height = 高 / 4;
    const m = 罩.getContext('2d')!;
    this.层.forEach((c, i) => {
      const 本 = 灯们.filter((_, k) => k % 3 === i);
      if (!本.length) return;
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, 罩.width, 罩.height);
      for (const d of 本) {
        const [x, y, r] = [d.x * 罩.width, d.y * 罩.height, (半径[d.类] * 远) / 4];
        const g = m.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.18, 'rgba(0,0,0,.86)');
        g.addColorStop(0.5, 'rgba(0,0,0,.36)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = g;
        m.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const p = c.getContext('2d')!;
      p.globalCompositeOperation = 'source-over';
      p.drawImage(图元, 0, 0, 宽, 高);
      p.globalCompositeOperation = 'multiply';
      p.fillStyle = '#ffdcae';
      p.fillRect(0, 0, 宽, 高);
      p.globalCompositeOperation = 'destination-in';
      p.imageSmoothingEnabled = true;
      p.drawImage(罩, 0, 0, 宽, 高);
      // 灯芯外的一点光晕
      p.globalCompositeOperation = 'lighter';
      if (!举火) for (const d of 本) {
        const 火 = d.类 >= 3;
        const [x, y, r] = [d.x * 宽, d.y * 高, 半径[d.类] * 0.42];
        const g = p.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 火 ? 'rgba(255,140,50,.5)' : 'rgba(255,190,96,.46)');
        g.addColorStop(0.35, 火 ? 'rgba(240,110,36,.2)' : 'rgba(255,170,76,.16)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        p.fillStyle = g;
        p.fillRect(x - r, y - r, r * 2, r * 2);
      }
      p.globalCompositeOperation = 'source-over';
    });
  }
}
