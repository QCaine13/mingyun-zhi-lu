// Shared visual tokens, reusable HTML/SVG components, D22 portrait/expression adapters,
// and Chinese lookup tables anchored strictly to docs/6-design/ui-visual-spec.md.

import type { ScalingTier } from '../combat/index.ts';
import type { EquipmentSlot, OfficerRole } from '../play/officers.ts';
import type { ShipBlueprintId, ShipMaterialId } from '../play/fleet.ts';
import type { RankTier } from '../play/ranks.ts';

export type ExpressionSlot =
  | 'neutral'
  | 'determined'
  | 'confident'
  | 'surprised'
  | 'shocked'
  | 'worried'
  | 'sweat';

export const KNOWN_PORTRAITS: ReadonlySet<string> = new Set([
  'qsir',
  'mate-inacio',
  'mate-beatriz',
  'mate-yusuf',
  'mate-helena',
  'mate-rodrigo',
  'mate-tariq',
]);

export const RANK_ZH: Readonly<Record<RankTier, string>> = {
  1: '平民',
  2: '骑士',
  3: '准男爵',
  4: '男爵',
  5: '子爵',
  6: '伯爵',
  7: '侯爵',
  8: '公爵',
};

export const ROLE_ZH: Readonly<Record<OfficerRole, string>> = {
  captain: '船长',
  'first-mate': '大副',
  navigator: '领航员',
  accountant: '主计长',
  surgeon: '船医',
  gunner: '炮手长',
  scholar: '学者',
};

export const EQUIPMENT_SLOT_ZH: Readonly<Record<EquipmentSlot, string>> = {
  weapon: '武器',
  armor: '护甲',
  instrument: '航海具',
};

export const EQUIPMENT_ZH: Readonly<Record<string, string>> = {
  cutlass: '弯刀 (战+8)',
  'leather-armor': '皮甲 (战+5)',
  compass: '罗盘 (航+8)',
  spyglass: '单筒望远镜 (航+12)',
  'herbal-kit': '草药箱 (识+6·医+2)',
  'lucky-charm': '幸运护符 (商+5·识+5)',
};

export const BLUEPRINT_ZH: Readonly<Record<ShipBlueprintId, string>> = {
  caravel: '卡拉维尔帆船',
  flute: '福禄特商船',
  'caravela-redonda': '圆帆卡拉维尔',
  carrack: '卡拉克大帆船',
  galleon: '盖伦重装帆船',
};

export const MATERIAL_ZH: Readonly<Record<ShipMaterialId, string>> = {
  pine: '松木',
  beech: '山毛榉',
  oak: '橡木',
  copper: '包铜龙骨',
};

export const BLOCKER_ZH: Readonly<Record<string, string>> = {
  singleFame: '单项声望',
  fameEach: '双项声望各需',
  totalFame: '总声望',
  investingPorts: '已投资港口数',
  singlePortInvestment: '单港累计投资(金)',
  totalInvestment: '总投资额(金)',
  commerce: '最高商业度',
  industry: '最高工业度',
  industrialPorts: '高工业港口数',
  developedPort: '均衡发展度(港)',
  homeDevelopment: '母港双发展度',
  captains: '备任航海士(人)',
  fullCaptains: 'Lv.3 资深船长(人)',
  convoyCharter: '托管商路特许',
  coreOfficers: '六大核心航海士齐聚',
};

export const SCALING_TIER_ZH: Readonly<Record<ScalingTier, { label: string; badgeCls: string }>> = {
  skirmish: { label: '前哨遇敌', badgeCls: 'wf-badge-ok' },
  raider: { label: '私掠劫掠队', badgeCls: 'wf-badge-ok' },
  squadron: { label: '中型分舰队', badgeCls: 'wf-badge-event' },
  armada: { label: '主力大舰队', badgeCls: 'wf-badge-dem' },
};

const PORTRAIT_INITIAL: Readonly<Record<string, { label: string; zh: string; bg: string; fg: string }>> = {
  'npc-duarte-lobo': { label: '杜', zh: '杜阿尔特船长', bg: '#6E2A1E', fg: '#F7F3E8' },
  'npc-lisbon-harbor-clerk': { label: '港', zh: '里斯本港务书记', bg: '#22396A', fg: '#F7F3E8' },
  'npc-lisbon-warehouse-keeper': { label: '栈', zh: '货栈管事', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-funchal-customs-clerk': { label: '税', zh: '丰沙尔验关官', bg: '#22396A', fg: '#F7F3E8' },
  'npc-funchal-physician': { label: '医', zh: '丰沙尔老医士', bg: '#245724', fg: '#F7F3E8' },
  'npc-funchal-cooper': { label: '匠', zh: '丰沙尔箍桶匠', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-safi-sugar-factor': { label: '商', zh: '萨菲糖商代理', bg: '#A77D22', fg: '#F7F3E8' },
  'npc-vasco-almeida': { label: '瓦', zh: '瓦斯科·阿尔梅达', bg: '#6E2A1E', fg: '#F7F3E8' },
  'npc-funchal-quarantine-clerk': { label: '检', zh: '丰沙尔检疫书吏', bg: '#22396A', fg: '#F7F3E8' },
  'npc-alvaro-pestana': { label: '阿', zh: '阿尔瓦罗·佩斯塔纳', bg: '#6E2A1E', fg: '#F7F3E8' },
  'npc-funchal-harbor-porter': { label: '力', zh: '丰沙尔码头脚夫', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-funchal-warehouse-keeper': { label: '仓', zh: '丰沙尔货栈管事', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-afonso-melo': { label: '梅', zh: '包税官阿方索·梅洛', bg: '#6E2A1E', fg: '#F7F3E8' },
  'npc-ribeira-weighmaster': { label: '秤', zh: '里贝拉司秤吏', bg: '#22396A', fg: '#F7F3E8' },
  'npc-ribeira-pewterer': { label: '锡', zh: '里贝拉锡匠', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-las-palmas-shipwright': { label: '船', zh: '拉斯帕尔马斯船匠', bg: '#5C4630', fg: '#F7F3E8' },
  'npc-las-palmas-customs-clerk': { label: '关', zh: '拉斯帕尔马斯税关吏', bg: '#22396A', fg: '#F7F3E8' },
  'captain-leonor': { label: '莱', zh: '莱昂诺尔', bg: '#4C2314', fg: '#F3EAD3' },
  corsair: { label: '寇', zh: '私掠船长', bg: '#7A241C', fg: '#F7F3E8' },
};

const OFFICER_NAME_ZH: Readonly<Record<string, string>> = {
  qsir: 'Qsir',
  'hero-qsir': 'Qsir',
  player: 'Qsir',
  'mate-inacio': '伊纳西奥',
  'mate-beatriz': '碧翠丝',
  'mate-yusuf': '优素福',
  'mate-helena': '海伦娜',
  'mate-rodrigo': '罗德里戈',
  'mate-tariq': '塔里克',
};

export function speakerDisplayName(key: string): string {
  return OFFICER_NAME_ZH[key] ?? PORTRAIT_INITIAL[key]?.zh ?? key;
}

export function escHtml(input: string): string {
  return String(input)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function normalizePortraitKey(key: string): string {
  if (key === 'hero-qsir' || key === 'player') return 'qsir';
  return key;
}

/** Map both M-B/art expressions and M-C debate emotions onto the 2×2 sprite grid offsets. */
export function expressionOffset(emotion: ExpressionSlot): string {
  switch (emotion) {
    case 'determined':
    case 'confident':
      return '100% 0%';
    case 'surprised':
    case 'shocked':
      return '0% 100%';
    case 'worried':
    case 'sweat':
      return '100% 100%';
    case 'neutral':
    default:
      return '0% 0%';
  }
}

export const UI_THEME_CSS = `
    :root {
      --parchment-light: #F7F3E8;
      --parchment-base: #F3EAD3;
      --parchment-muted: #E6D9B8;
      --ink-primary: #342314;
      --ink-heading: #4C2314;
      --ink-lineart: #5C4630;
      --brass-gold: #C9A24C;
      --brass-dark: #A77D22;
      --seal-crimson: #8C3424;
      --seal-deep: #7A241C;
      --cobalt-royal: #1E4492;
      --cobalt-deep: #22396A;
      --trade-emerald: #245724;
      --toast-espresso: rgba(48, 34, 22, 0.94);
    }
    .qmx-num { font-variant-numeric: tabular-nums; }
    .qmx-portrait-frame {
      display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
      background: var(--parchment-light);
      border: 2px solid var(--brass-dark);
      box-shadow: inset 0 0 0 1px rgba(201,162,76,0.55), 0 3px 10px rgba(30,20,10,0.22);
      border-radius: 5px; overflow: hidden; flex-shrink: 0;
    }
    .qmx-portrait-frame img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
    .qmx-expr-box {
      position: relative;
      background-color: var(--parchment-light);
      background-repeat: no-repeat;
      border: 2px solid var(--brass-dark);
      box-shadow: inset 0 0 0 2px var(--brass-gold), 0 4px 12px rgba(20,12,6,0.25);
      border-radius: 6px; overflow: hidden; flex-shrink: 0;
    }
    .qmx-sprite-badge {
      display: inline-block; flex-shrink: 0;
      background-color: var(--parchment-light);
      background-repeat: no-repeat;
      background-size: 900% 400%;
      background-position: 0% 0%;
      image-rendering: pixelated;
      border: 1.5px solid var(--brass-dark);
      box-shadow: inset 0 0 0 1px rgba(201,162,76,0.45);
      border-radius: 5px;
    }
    .qmx-dev-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px;
      margin-bottom: 10px;
    }
    .qmx-dev-card {
      background: rgba(247,243,232,0.75); border: 1px solid #C8B388; border-radius: 4px;
      padding: 6px 8px; font-size: 11.5px;
    }
    .qmx-meter {
      position: relative; height: 8px; background: #DFD2B2; border-radius: 4px;
      overflow: hidden; margin: 5px 0 3px; border: 1px solid #BEA87A;
    }
    .qmx-meter-fill { height: 100%; transition: width .2s ease; }
    .qmx-fleet-slots {
      display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; margin-bottom: 10px;
    }
    .qmx-slot {
      padding: 5px 4px; border-radius: 4px; text-align: center; font-size: 11px;
      border: 1px solid #BDA87C; background: #EFE4C8;
    }
    .qmx-slot.filled { border-color: var(--cobalt-royal); background: #E3ECF8; color: #162B54; font-weight: 700; }
    .qmx-slot.open { border-style: dashed; border-color: var(--brass-dark); background: #F7F3E8; }
    .qmx-slot.locked { background: #DDD4BE; color: #75654D; border-color: #B9AA8B; opacity: 0.78; }
    .qmx-slot.tier2 { box-shadow: inset 0 2px 0 var(--brass-gold); }
    .qmx-refit-bar {
      display: flex; height: 12px; border-radius: 4px; overflow: hidden;
      border: 1px solid var(--ink-lineart); margin: 6px 0;
    }
    .qmx-pill-voyager {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 99px;
      background: #E2EBFA; color: var(--cobalt-royal); border: 1px solid var(--cobalt-royal); font-size: 11px; font-weight: 700;
    }
    .qmx-pill-captain {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 99px;
      background: linear-gradient(90deg, #8C3424, #A77D22); color: #FBF4E4; border: 1px solid #C9A24C; font-size: 11px; font-weight: 700;
    }
    .qmx-qte-wrap {
      padding: 8px 12px; border-radius: 6px; border: 2px solid var(--brass-dark);
      background: rgba(243, 234, 211, 0.96); box-shadow: 0 4px 16px rgba(15, 10, 5, 0.35);
    }
    .qmx-qte-wrap.captain { border-color: var(--seal-crimson); }
    .qmx-qte-track {
      position: relative; height: 18px; border-radius: 9px; overflow: hidden;
      background: #DFD2B2; border: 1.5px solid var(--ink-lineart); margin: 6px 0;
    }
    .qmx-qte-green {
      position: absolute; top: 0; bottom: 0; background: rgba(36, 87, 36, 0.45);
    }
    .qmx-qte-perfect {
      position: absolute; top: 0; bottom: 0; background: rgba(201, 162, 76, 0.85);
      box-shadow: 0 0 6px rgba(201, 162, 76, 0.9);
    }
    .qmx-qte-cursor {
      position: absolute; top: -2px; bottom: -2px; width: 4px; margin-left: -2px;
      background: var(--seal-crimson); border-radius: 2px; box-shadow: 0 0 4px rgba(0,0,0,0.45);
    }
    .qmx-seq-chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin: 6px 0; }
    .qmx-seq-chip {
      padding: 4px 10px; border-radius: 4px; border: 1.5px solid var(--ink-lineart);
      background: var(--parchment-light); color: var(--ink-primary); font-weight: 700; font-size: 12px;
    }
    .qmx-seq-chip.done { background: #DCEBD9; border-color: var(--trade-emerald); color: var(--trade-emerald); }
    .qmx-seq-chip.curr { background: #FBF1D4; border-color: var(--seal-crimson); box-shadow: 0 0 0 2px rgba(201,162,76,0.45); }
    .qmx-perfect-flash {
      animation: qmxGoldFlash 0.18s ease-out;
    }
    @keyframes qmxGoldFlash {
      0% { box-shadow: inset 0 0 0 6px rgba(201,162,76,0.95), 0 0 24px rgba(201,162,76,0.9); }
      100% { box-shadow: inset 0 0 0 0 rgba(201,162,76,0), 0 0 0 rgba(201,162,76,0); }
    }
  `;

function emblemFallbackHtml(key: string, label: string, widthPx: number, heightPx: number): string {
  const entry = PORTRAIT_INITIAL[key];
  const spec = entry ?? { label: label.slice(0, 1) || '客', zh: label, bg: '#4C2314', fg: '#F7F3E8' };
  const fontSize = Math.round(Math.min(widthPx, heightPx) * 0.42);
  return `<div class="qmx-portrait-frame" style="width:${widthPx}px;height:${heightPx}px;background:radial-gradient(circle at 50% 35%, ${spec.bg}, #2C1A10);color:${spec.fg}">
    <div style="font:700 ${fontSize}px 'Songti SC','Noto Serif SC',serif;letter-spacing:1px">${escHtml(spec.label)}</div>
    <div style="font-size:10.5px;opacity:.9;margin-top:4px;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(spec.zh)}</div>
  </div>`;
}

export function renderPortraitCardHtml(rawKey: string, label: string, widthPx = 84): string {
  const key = normalizePortraitKey(rawKey);
  const heightPx = Math.round((widthPx * 4) / 3);
  if (!KNOWN_PORTRAITS.has(key)) return emblemFallbackHtml(key, label, widthPx, heightPx);
  return `<div class="qmx-portrait-frame" style="width:${widthPx}px;height:${heightPx}px">
    <img src="/portraits/${escHtml(key)}-portrait.png" alt="${escHtml(label)}" />
  </div>`;
}

export function renderExpressionAvatarHtml(rawKey: string, emotion: ExpressionSlot, label: string, sizePx = 112): string {
  const key = normalizePortraitKey(rawKey);
  if (!KNOWN_PORTRAITS.has(key)) return emblemFallbackHtml(key, label, sizePx, sizePx);
  const pos = expressionOffset(emotion);
  return `<div class="qmx-expr-box" title="${escHtml(label)} (${escHtml(emotion)})"
    style="width:${sizePx}px;height:${sizePx}px;background-image:url('/portraits/${escHtml(key)}-expressions.png');background-size:200% 200%;background-position:${pos};"></div>`;
}

/** Render standing Col-0 Row-0 HD-2D sprite cell from Qsir or T-044 officer 4x9 sheets. */
export function renderOfficerSpriteBadgeHtml(rawKey: string, label: string, widthPx = 48): string {
  const key = normalizePortraitKey(rawKey);
  if (!KNOWN_PORTRAITS.has(key)) return '';
  const heightPx = Math.round((widthPx * 76) / 64);
  const src = key === 'qsir' ? '/sprites/qsir.png' : `/sprites/officers/${escHtml(key)}.png`;
  return `<div class="qmx-sprite-badge" role="img" aria-label="${escHtml(label)}" title="${escHtml(label)}"
    style="width:${widthPx}px;height:${heightPx}px;background-image:url('${src}');"></div>`;
}

export function renderMarketSparklineSvg(points: readonly { day: number; reference: number }[], currentIndexPct: number): string {
  const w = 104;
  const h = 24;
  if (points.length < 2) {
    const color = currentIndexPct > 105 ? '#8C3424' : currentIndexPct < 95 ? '#245724' : '#5C4630';
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="vertical-align:middle">
      <line x1="2" y1="12" x2="62" y2="12" stroke="#BFA980" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="66" cy="12" r="2.5" fill="${color}"/>
      <text x="${w - 2}" y="15" text-anchor="end" font-size="9.5" fill="${color}" font-weight="700">${Math.round(currentIndexPct)}%</text>
    </svg>`;
  }
  const vals = points.map((p) => p.reference);
  const lo = Math.min(...vals) * 0.96;
  const hi = Math.max(...vals) * 1.04;
  const span = Math.max(0.01, hi - lo);
  const coords = points.map((p, i) => {
    const x = 3 + (i / (points.length - 1)) * (w - 36);
    const y = h - 4 - ((p.reference - lo) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = currentIndexPct > 100 ? '#8C3424' : '#245724';
  const last = coords[coords.length - 1]!.split(',');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="vertical-align:middle">
    <line x1="2" y1="${(h / 2).toFixed(1)}" x2="${w - 34}" y2="${(h / 2).toFixed(1)}" stroke="#BFA980" stroke-width="1" stroke-dasharray="2 2"/>
    <polyline fill="none" stroke="${stroke}" stroke-width="1.6" points="${coords.join(' ')}"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="2.4" fill="${stroke}"/>
    <text x="${w - 2}" y="15" text-anchor="end" font-size="9.5" fill="${stroke}" font-weight="700">${Math.round(currentIndexPct)}%</text>
  </svg>`;
}

export interface QteBarRenderOpts {
  label: string;
  kind: 'timing-bar' | 'sequence' | 'counter';
  difficulty: 'voyager' | 'captain';
  cursor?: number;
  greenStart?: number;
  greenEnd?: number;
  perfectStart?: number;
  perfectEnd?: number;
  keys?: readonly string[];
  acceptKeys?: readonly string[];
  keyIndex?: number;
  remainingSec: number;
  timeLimitSec: number;
  actPrefix?: string;
}

const QTE_KEY_LABEL: Readonly<Record<string, string>> = {
  Space: 'Space 确认',
  confirm: 'Space 确认',
  parry: 'J 格挡',
  dodge: 'K 闪避',
  up: '↑',
  down: '↓',
  left: '← 左躲避',
  right: '→ 右躲避',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

export function renderQteBarHtml(opts: QteBarRenderOpts): string {
  const pill = opts.difficulty === 'captain'
    ? '<span class="qmx-pill-captain">船长荣耀</span>'
    : '<span class="qmx-pill-voyager">航海家</span>';
  const remTxt = Math.max(0, opts.remainingSec).toFixed(1);
  const actPrefix = opts.actPrefix ?? 'qte-key';

  let body = '';
  if (opts.kind === 'timing-bar' || opts.kind === 'counter') {
    const gs = Math.max(0, Math.min(1, opts.greenStart ?? 0.35)) * 100;
    const gw = Math.max(0, Math.min(100 - gs, ((opts.greenEnd ?? 0.65) * 100) - gs));
    const ps = Math.max(0, Math.min(1, opts.perfectStart ?? 0.45)) * 100;
    const pw = Math.max(0, Math.min(100 - ps, ((opts.perfectEnd ?? 0.55) * 100) - ps));
    const cur = Math.max(0, Math.min(1, opts.cursor ?? 0)) * 100;
    const cKeys = opts.acceptKeys?.length ? opts.acceptKeys : ['parry', 'dodge'];
    const hintKey = opts.kind === 'counter' ? cKeys.map((k) => QTE_KEY_LABEL[k] ?? k).join(' / ') : 'Space / 点击判定';
    body = `<div class="qmx-qte-track">
      <div class="qmx-qte-green" style="left:${gs.toFixed(1)}%;width:${gw.toFixed(1)}%"></div>
      <div class="qmx-qte-perfect" style="left:${ps.toFixed(1)}%;width:${pw.toFixed(1)}%"></div>
      <div class="qmx-qte-cursor" style="left:${cur.toFixed(1)}%"></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px">
      <span>按 <b>${escHtml(hintKey)}</b> 命中亮金核心区</span>
      ${opts.kind === 'counter'
        ? `<span style="display:flex;gap:6px">${cKeys.map((k) => `<button type="button" data-act="${escHtml(actPrefix)}" data-key="${escHtml(k)}">${escHtml(QTE_KEY_LABEL[k] ?? k)}</button>`).join('')}</span>`
        : `<button type="button" class="primary" data-act="${escHtml(actPrefix)}" data-key="confirm">立即命中 [Space]</button>`}
    </div>`;
  } else {
    const keys = opts.keys ?? [];
    const idx = opts.keyIndex ?? 0;
    const chips = keys.map((k, i) => {
      const cls = i < idx ? 'qmx-seq-chip done' : i === idx ? 'qmx-seq-chip curr' : 'qmx-seq-chip';
      const lbl = QTE_KEY_LABEL[k] ?? k;
      return `<button type="button" class="${cls}" data-act="${escHtml(actPrefix)}" data-key="${escHtml(k)}">${escHtml(lbl)}</button>`;
    }).join('<span>→</span>');
    body = `<div class="qmx-seq-chips">${chips}</div>
      <div style="font-size:11.5px;opacity:.85">按高亮顺序按键或直接点击对应按键徽章</div>`;
  }

  return `<div class="qmx-qte-wrap ${opts.difficulty === 'captain' ? 'captain' : ''}">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
      <span style="display:flex;align-items:center;gap:8px"><b>${escHtml(opts.label)}</b>${pill}</span>
      <span class="qmx-num" style="font-size:12px;color:#8C3424;font-weight:700">剩余 ${remTxt}s</span>
    </div>
    ${body}
  </div>`;
}
