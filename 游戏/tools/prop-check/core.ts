// prop:check, the pure core (browser-safe: no node APIs): every step of the acceptance check of one
// prop definition (prop-designer.md §3.7) from data the caller supplies — the definition's raw JSON
// (and its file text, for byte stability), the sizes of the atlas PNGs and the raw port files.
// The node entry ./check.ts reads those from disk (`npm run prop:check`, the MCP check_prop tool);
// the workshop (src/editor/workshop/check.ts) supplies them over HTTP. The prop registry must already
// hold the definition (node: syncPropRegistry; the workshop registers its draft) so ports validate
// against it.
//
// Every step carries `detail` in Chinese (what the owner reads in the workshop and the CLI) and `en`,
// the same in English (agents: `npm run prop:check -- <id> --en`, MCP check_prop {lang: "en"}, and
// both are always in the JSON report).
import { checkLayout } from '../../src/port/layout.ts';
import { STYLES } from '../../src/port/styles.ts';
import { formatPropDef } from '../../src/props/format.ts';
import { PROP_BUDGETS, type PropDef } from '../../src/props/types.ts';
import { checkPropDef, readyStyles } from '../../src/props/validate.ts';
import { geometryChecks, type AtlasSize } from './geometry.ts';

/** 'note' = a notice that never fails the check (e.g. a schema field the builder does not implement yet) */
export type Status = 'pass' | 'fail' | 'todo' | 'skip' | 'note';
export interface PropCheckStep {
  /** '1-structure' … numbered after prop-designer.md §3.7 where they implement one of its checks */
  name: string;
  status: Status;
  /** Chinese */
  detail: string;
  /** English */
  en: string;
}
export interface PropCheckReport {
  id: string;
  rev: string | null;
  /** every implemented check passed (the 'todo' checks are listed, never counted as passed) */
  pass: boolean;
  steps: PropCheckStep[];
  problems?: string[];
}
export type Lang = 'zh' | 'en';

/** zh names of the steps (UIs and the zh summary). */
export const PROP_STEP_ZH: Readonly<Record<string, string>> = {
  '1-structure': '结构',
  notice: '提示',
  '6-regions': '地域',
  atlases: '图集文件',
  'budget-declared': '声明预算',
  ports: '用到它的港口',
  '2-texel-density': '贴图密度',
  '3-footprint': '占地与特征',
  '4-budget': '预算实测',
  '5-motion': '动作',
  '7-9-live': '在线检查',
};

/** Live checks of §3.7 (need the dev server and an automated readability measure): not implemented. */
export const NOT_IMPLEMENTED: readonly PropCheckStep[] = [
  {
    name: '7-9-live',
    status: 'todo',
    detail: '四朝向可读、夜间可读、联系表——没有自动判定（联系表用截图接口 / animate_prop 拍，人眼判断）',
    en: 'four-yaw readability, night readability, contact sheet — not implemented as an automatic check (contact sheets are made through the screenshot endpoint, judged by eye)',
  },
];
/** The geometry checks 2-5 (./geometry.ts), by name. */
export const GEOMETRY_STEPS = ['2-texel-density', '3-footprint', '4-budget', '5-motion'] as const;

const S = (name: string, status: Status, detail: string, en: string): PropCheckStep => ({ name, status, detail, en });

export interface PropCheckInput {
  /** the definition's raw JSON (a parsed file or the workshop's draft) */
  raw: unknown;
  /** its file text: byte stability is checked against it (omitted = a draft, formatted on save) */
  text?: string;
  /** the file name's id (a definition whose id differs fails) */
  fileId?: string;
  /** sizes of public/props/<atlas>.png (null = missing) */
  atlasSize: AtlasSize;
  /** raw port files (only those placing the type matter) */
  ports: readonly { id: string; raw: unknown }[];
}

/** Runs every implemented step (the registry must already hold the definition). */
export function propCheckSteps(input: PropCheckInput): { def?: PropDef; pass: boolean; steps: PropCheckStep[]; problems: string[] } {
  const steps: PropCheckStep[] = [];
  const geoNotRun = (zh: string, en: string) => steps.push(...GEOMETRY_STEPS.map((name) => S(name, 'fail', `未运行：${zh}`, `not run: ${en}`)));
  const r = checkPropDef(input.raw);
  const problems = [...r.problems];
  const def = r.def;
  if (def && input.fileId !== undefined && def.id !== input.fileId) problems.push(`the file's id "${def.id}" differs from its file name "${input.fileId}"`);
  if (!def || problems.length) {
    const list = `${problems.slice(0, 3).join('; ')}${problems.length > 3 ? ' …' : ''}`;
    steps.push(S('1-structure', 'fail', `${problems.length} 个问题：${list}`, `${problems.length} problem(s): ${list}`));
    geoNotRun('定义无效', 'the definition is invalid');
    steps.push(...NOT_IMPLEMENTED);
    return { pass: false, steps, problems };
  }
  // 1 structure
  const stable = input.text === undefined || formatPropDef(def) === input.text;
  const shape = `${def.builder}，${def.placement.kind}，${def.parts.length} 个部件，${def.animation.length} 个动作`;
  steps.push(
    stable
      ? S('1-structure', 'pass', `有效（${shape}）；格式化字节稳定`, `valid (${def.builder}, ${def.placement.kind}, ${def.parts.length} part(s), ${def.animation.length} motion(s)); formatting byte-stable`)
      : S('1-structure', 'fail', '有效，但文件不是规范格式（用 create_prop_def / apply_prop_def_ops 或内容接口重写一次）', 'valid, but the file is not in canonical formatting (rewrite it through create_prop_def / apply_prop_def_ops or the content API)'),
  );
  for (const n of r.notices) steps.push(S('notice', 'note', n.replace(/^showAt \[(.*)\] is not implemented by the part builder yet: the prop shows at every time of day$/, '只在 [$1] 出现（showAt）：部件构建器还没实现，道具全天显示'), n));

  // 6 regional coverage
  const ready = readyStyles();
  if (def.styles === 'any') steps.push(S('6-regions', 'pass', `"styles": "any"——有意在所有风格里都一样（${ready.join('、')}）`, `"styles": "any" — deliberately the same in every style (${ready.join(', ')})`));
  else {
    const st = def.styles;
    const missing = ready.filter((x) => !(x in st));
    const describe = (x: string, lang: Lang) => {
      const o = st[x];
      if (!o) return lang === 'zh' ? `${x} 缺失` : `${x} missing`;
      if (o.absent) return lang === 'zh' ? `${x} 不出现（absent）` : `${x} absent`;
      const what = [o.tints ? `tints ${Object.keys(o.tints).join('/')}` : '', o.parts ? `parts ${Object.keys(o.parts).join('/')}` : '', o.occluderHeight !== undefined ? `occluder ${o.occluderHeight}` : ''].filter(Boolean);
      if (what.length) return `${x} ${what.join(', ')}`;
      return lang === 'zh' ? `${x} {}（默认样子；代码道具由风格包画）` : `${x} {} (default look; for a code builder: the style kit draws it)`;
    };
    const extra = Object.keys(st).filter((x) => !ready.includes(x));
    const label = (x: string) => STYLES.find((q) => q.id === x)?.label ?? x;
    steps.push(
      S(
        '6-regions',
        missing.length ? 'fail' : 'pass',
        `${ready.map((x) => describe(x, 'zh')).join('；')}${extra.length ? `；另有 ${extra.map((x) => `${x}（${label(x)}，尚未就绪）`).join('、')}` : ''}`,
        `${ready.map((x) => describe(x, 'en')).join('; ')}${extra.length ? `; also ${extra.map((x) => `${x} (${label(x)}, not ready yet)`).join(', ')}` : ''}`,
      ),
    );
  }

  // atlases present, budget declared, ports using the type still validate
  const atlases = [...new Set(def.parts.map((q) => q.atlas).filter((a): a is string => !!a))];
  const missingAtlas = atlases.filter((a) => !input.atlasSize(a));
  const files = missingAtlas.map((a) => `public/props/${a}.png`);
  steps.push(
    atlases.length
      ? missingAtlas.length
        ? S('atlases', 'fail', `缺少 ${files.join('、')}`, `missing ${files.join(', ')}`)
        : S('atlases', 'pass', `${atlases.length} 个图集文件都在`, `${atlases.length} atlas file(s) present`)
      : S('atlases', 'pass', '没有图集部件（只用材质）', 'no atlas parts (materials only)'),
  );
  const cls = (t: number) => (t <= PROP_BUDGETS.small ? ['小件', 'small'] : t <= PROP_BUDGETS.medium ? ['中件', 'medium'] : ['大件', 'large']);
  steps.push(
    def.budget
      ? S('budget-declared', 'pass', `声明 ${def.budget.triangles} 个三角形（${cls(def.budget.triangles)[0]}）；实测见「预算实测」`, `declares ${def.budget.triangles} triangles (${cls(def.budget.triangles)[1]}); measured against geometry in 4-budget`)
      : S('budget-declared', 'pass', '代码道具：不声明预算（几何在代码里）', 'code builder: no declared budget (its geometry is code)'),
  );
  const users: string[] = [];
  const broken: string[] = [];
  for (const p of input.ports) {
    const n = ((p.raw as { props?: { type?: unknown }[] } | null)?.props ?? []).filter((q) => q?.type === def.id).length;
    if (!n) continue;
    users.push(`${p.id} (${n})`);
    const c = checkLayout(p.raw);
    if (c.problems.length) broken.push(`${p.id}: ${c.problems.slice(0, 2).join('; ')}`);
  }
  steps.push(
    users.length
      ? S('ports', broken.length ? 'fail' : 'pass', `用在 ${users.join('、')}${broken.length ? `；无效：${broken.join(' | ')}` : '；都能通过校验'}`, `used by ${users.join(', ')}${broken.length ? `; INVALID: ${broken.join(' | ')}` : '; all validate'}`)
      : S('ports', 'pass', '还没有摆进任何港口', 'not placed in any port yet'),
  );
  // 2-5 geometry: built with the game's part builder; code builders are the code core's
  if (def.builder === 'parts') steps.push(...geometryChecks(def, input.atlasSize));
  else steps.push(...GEOMETRY_STEPS.map((name) => S(name, 'skip', `代码道具（${def.builder}）：几何是代码核心的（src/port/build），不是由部件构建`, `code builder (${def.builder}): its geometry is the code core's (src/port/build), not built from parts`)));
  steps.push(...NOT_IMPLEMENTED);
  return { def, pass: steps.every((x) => x.status !== 'fail'), steps, problems };
}

/** Text report; `lang` picks the detail language ('zh' default: the owner's; 'en' for agents). */
export function summarize(r: PropCheckReport, maxProblems = 20, lang: Lang = 'zh'): string {
  const todo = r.steps.filter((x) => x.status === 'todo').length;
  const head =
    lang === 'zh'
      ? `${r.pass ? 'PASS' : 'FAIL'} ${r.id}${r.rev ? ` rev=${r.rev}` : ''} —— 离线检查${r.pass ? '通过' : '未通过'}；${todo} 项在线检查未实现（不算通过）`
      : `${r.pass ? 'PASS' : 'FAIL'} ${r.id}${r.rev ? ` rev=${r.rev}` : ''} — offline checks ${r.pass ? 'passed' : 'failed'}; ${todo} live check(s) NOT IMPLEMENTED (not passed)`;
  const mark = { pass: 'ok  ', fail: 'FAIL', todo: 'TODO', skip: 'skip', note: 'NOTE' } as const;
  const lines = r.steps.map((x) => `  ${mark[x.status]} ${x.name}${lang === 'zh' && PROP_STEP_ZH[x.name] ? `（${PROP_STEP_ZH[x.name]}）` : ''}: ${lang === 'zh' ? x.detail : x.en}`);
  if (r.problems?.length) lines.push(`problems (${r.problems.length}):`, ...r.problems.slice(0, maxProblems).map((p) => `  - ${p}`), ...(r.problems.length > maxProblems ? [`  … +${r.problems.length - maxProblems} more`] : []));
  return [head, ...lines].join('\n');
}
