// Acceptance check of one port: the single answer to "is this map done?". Shared by
// `npm run port:check` (cli.ts) and the MCP `check_port` tool. Offline parts always run; the live
// parts (in-game visibility survey, screenshot set) need the Vite dev server + an open app tab and
// are reported as SKIPPED (never as passed) when it is not available.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WARNING_KEYS, analyzeLayout, preciseFindings, type Finding, type PreciseReport } from '../../src/port/analyze.ts';
import { formatPort, parsePort } from '../../src/port/format.ts';
import { LayoutError, anchorText, doorCell, isAnchoredProp, isFunctionalKind, spanEndPoint, type PortLayout } from '../../src/port/layout.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
import { PORTS_DIR, isValidPortId, revOf } from '../portFiles.ts';

/** Thresholds of the live checks (in-game visibility survey, POST /__ports/:id/visibility). */
export const VISIBILITY_THRESHOLDS = {
  /** share of surveyed positions where less than half of the hero is visible, at yaw 0 */
  yaw0Below05Max: 0.2,
  /** the survey runs with the occluder cut-away OFF (what the town itself shows) */
  cutaway: false,
  /** positions sampled by the survey */
  count: 200,
} as const;

/** Finding keys that can never be allowed: real movement cannot reach a door, an NPC or stairs. */
export const HARD_KEYS: readonly string[] = ['precise-door', 'precise-npc', 'precise-stairs'];

/** Default allow-list file: { "<port id>": { "allow": ["<warning key>", …], "reason": "…", "archived"?: true } }. */
export const ALLOW_FILE = fileURLToPath(new URL('./allow.json', import.meta.url));

export interface AllowEntry {
  allow: string[];
  reason: string;
  archived?: boolean;
}

export function readAllowList(file = ALLOW_FILE): Record<string, AllowEntry> {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, AllowEntry>;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw e;
  }
}

export type Status = 'pass' | 'fail' | 'skip';
export interface CheckStep {
  name: 'validate' | 'roundtrip' | 'attachments' | 'analysis' | 'precise' | 'visibility' | 'shots';
  status: Status;
  detail: string;
}

export interface CheckReport {
  id: string;
  rev: string | null;
  pass: boolean;
  steps: CheckStep[];
  /** analysis + precise findings, each marked allowed or not */
  findings: (Finding & { allowed: boolean })[];
  /** keys allowed for this run (allow list + --allow) and why */
  allowed: { keys: string[]; reason: string | null; archived: boolean };
  problems?: string[];
  precise?: Omit<PreciseReport, 'findings'>;
  visibility?: unknown;
  shots?: string[];
}

export interface CheckOptions {
  portsDir?: string;
  /** dev server base URL for the live parts; null = offline (live parts skipped) */
  devUrl?: string | null;
  /** write the standard screenshot set here (needs the dev server) */
  shotsDir?: string;
  /** extra allowed warning keys (on top of the allow list) */
  allow?: string[];
  /** allow-list entries (default: tools/port-check/allow.json) */
  allowList?: Record<string, AllowEntry>;
  timeoutMs?: number;
}

type DevAnswer = { ok: true; res: Response } | { ok: false; unavailable: boolean; why: string };

/** POST JSON to the dev server; 404 / 503 / no connection / timeout => unavailable. */
export async function devPost(devUrl: string, path: string, body: unknown, timeoutMs = 120_000): Promise<DevAnswer> {
  const url = `${devUrl.replace(/\/+$/, '')}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code ?? (e instanceof Error ? e.name : String(e));
    return { ok: false, unavailable: true, why: `${url}: ${code === 'ECONNREFUSED' ? 'connection refused' : code === 'TimeoutError' ? 'timed out' : code}` };
  }
  if (res.ok) return { ok: true, res };
  let detail = '';
  try {
    const t = await res.text();
    try {
      detail = String((JSON.parse(t) as { error?: unknown }).error ?? t);
    } catch {
      detail = t;
    }
  } catch {
    /* ignore */
  }
  return { ok: false, unavailable: res.status === 404 || res.status === 503, why: `${url}: HTTP ${res.status} ${detail.slice(0, 200)}`.trim() };
}

const NO_DEV = 'dev server not available (needs `npm run dev` and the game open in a browser tab)';

/** The standard screenshot set: overview; spawn + every functional door at day and dusk; spawn at yaw 90/180/270. */
export function shotPlan(L: PortLayout): { name: string; body: Record<string, unknown> }[] {
  const sx = L.spawn.x;
  const sz = L.spawn.z;
  const plan: { name: string; body: Record<string, unknown> }[] = [{ name: 'overview-day', body: { time: 'day', view: 'overview' } }];
  for (const time of ['day', 'dusk']) plan.push({ name: `spawn-${time}`, body: { time, view: { x: sx, z: sz, zoom: 1, yaw: 0 }, hero: true } });
  for (const b of L.buildings) {
    if (!isFunctionalKind(b.kind)) continue;
    const d = doorCell(b);
    for (const time of ['day', 'dusk']) plan.push({ name: `door-${b.id}-${time}`, body: { time, view: { x: d.x + 0.5, z: d.z + 0.5, zoom: 1, yaw: 0 }, hero: { x: d.x + 0.5, z: d.z + 0.5 } } });
  }
  for (const yaw of [90, 180, 270]) plan.push({ name: `spawn-yaw${yaw}`, body: { time: 'day', view: { x: sx, z: sz, zoom: 1, yaw }, hero: true } });
  return plan;
}

export async function checkPort(id: string, opts: CheckOptions = {}): Promise<CheckReport> {
  const dir = opts.portsDir ?? PORTS_DIR;
  const entry = (opts.allowList ?? readAllowList())[id];
  const allowKeys = [...new Set([...(entry?.allow ?? []), ...(opts.allow ?? [])])];
  const report: CheckReport = { id, rev: null, pass: false, steps: [], findings: [], allowed: { keys: allowKeys, reason: entry?.reason ?? null, archived: entry?.archived === true } };
  const step = (name: CheckStep['name'], status: Status, detail: string) => report.steps.push({ name, status, detail });
  const unknownKeys = allowKeys.filter((k) => !(WARNING_KEYS as readonly string[]).includes(k));

  // 1. the file validates
  if (!isValidPortId(id)) {
    step('validate', 'fail', `invalid port id "${id}"`);
    return report;
  }
  let text: string;
  try {
    text = readFileSync(join(dir, `${id}.json`), 'utf8');
  } catch (e) {
    step('validate', 'fail', (e as NodeJS.ErrnoException).code === 'ENOENT' ? `port "${id}" not found in ${dir}` : String(e));
    return report;
  }
  report.rev = revOf(text);
  syncNpcRegistry(); // definition-file NPC archetypes (src/content/npcs or QIMINGXING_NPCS_DIR)
  syncPropRegistry(); // definition-file prop types (src/content/props or QIMINGXING_PROPS_DIR)
  let L: PortLayout;
  try {
    L = parsePort(text);
  } catch (e) {
    if (!(e instanceof LayoutError)) throw e;
    report.problems = e.problems;
    step('validate', 'fail', `${e.problems.length} problem(s): ${e.problems.slice(0, 3).join('; ')}${e.problems.length > 3 ? ' …' : ''}`);
    return report;
  }
  step('validate', 'pass', `${L.width}x${L.depth}, ${L.buildings.length} buildings`);

  // 2. byte-stable formatting
  const formatted = formatPort(L);
  if (formatted === text) step('roundtrip', 'pass', 'formatPort(parsePort(file)) === file');
  else {
    const a = text.split('\n');
    const b = formatted.split('\n');
    const line = a.findIndex((l, i) => l !== b[i]);
    step('roundtrip', 'fail', `the file is not in the house format (first difference at line ${line + 1}); rewrite it with replace_port or any apply_ops`);
  }


  // 2b. wall / roof / span props: every anchor resolves to an existing building wall (or a pole)
  const anchored = L.props.map((p, i) => ({ p, i })).filter(({ p }) => isAnchoredProp(p));
  const dangling: string[] = [];
  for (const { p, i } of anchored) {
    const ends = p.attach ? [p.attach] : (p.span ?? []);
    if (!ends.length) dangling.push(`props[${i}] (${p.type}) has no anchor`);
    for (const a of ends) if (!spanEndPoint(L, a)) dangling.push(`props[${i}] (${p.id ?? p.type}) -> ${anchorText(a)}`);
  }
  step('attachments', dangling.length ? 'fail' : 'pass', anchored.length ? (dangling.length ? `unresolved: ${dangling.join('; ')}` : `${anchored.length} wall / roof / span prop(s), every anchor resolves`) : 'no wall / roof / span props');
  // 3. analysis warnings (allow-listed keys are reported but do not fail)
  const allowed = (k: string) => allowKeys.includes(k) && !HARD_KEYS.includes(k);
  const a = analyzeLayout(L);
  for (const f of a.findings) report.findings.push({ ...f, allowed: allowed(f.key) });
  const badA = a.findings.filter((f) => !allowed(f.key));
  step(
    'analysis',
    badA.length ? 'fail' : 'pass',
    `${a.findings.length} warning(s)${a.findings.length - badA.length ? `, ${a.findings.length - badA.length} allowed` : ''}${unknownKeys.length ? `; unknown allow keys: ${unknownKeys.join(', ')}` : ''}`,
  );

  // 4. real-movement reachability
  const p = preciseFindings(L);
  const { findings: pf, ...precise } = p;
  report.precise = precise;
  for (const f of pf) report.findings.push({ ...f, allowed: allowed(f.key) });
  const badP = pf.filter((f) => !allowed(f.key));
  step('precise', badP.length ? 'fail' : 'pass', pf.length ? `${pf.length} finding(s)${pf.length - badP.length ? `, ${pf.length - badP.length} allowed` : ''} (${Math.round(p.ms)} ms)` : `clean (${p.positions} positions, ${Math.round(p.ms)} ms)`);

  // 5. live: in-game visibility survey
  if (!opts.devUrl) step('visibility', 'skip', 'offline run');
  else {
    const r = await devPost(opts.devUrl, `/__ports/${id}/visibility`, { count: VISIBILITY_THRESHOLDS.count, yaws: [0, 90, 180, 270], cutaway: VISIBILITY_THRESHOLDS.cutaway }, opts.timeoutMs);
    if (!r.ok) step('visibility', r.unavailable ? 'skip' : 'fail', r.unavailable ? `${NO_DEV}: ${r.why}` : r.why);
    else {
      const v = (await r.res.json()) as { byYaw?: Record<string, { n: number; below05: number; median: number }> };
      report.visibility = v;
      const y0 = v.byYaw?.['0'];
      if (!y0) step('visibility', 'fail', 'survey answer has no byYaw["0"]');
      else {
        const others = Object.entries(v.byYaw ?? {})
          .filter(([k]) => k !== '0')
          .map(([k, s]) => `yaw${k} ${Math.round(s.below05 * 100)}%`)
          .join(', ');
        step(
          'visibility',
          y0.below05 <= VISIBILITY_THRESHOLDS.yaw0Below05Max ? 'pass' : 'fail',
          `yaw0: ${Math.round(y0.below05 * 100)}% of ${y0.n} positions show < half the hero (limit ${Math.round(VISIBILITY_THRESHOLDS.yaw0Below05Max * 100)}%, cut-away off)${others ? `; ${others}` : ''}`,
        );
      }
    }
  }

  // 6. live: screenshot set
  if (opts.shotsDir) {
    if (!opts.devUrl) step('shots', 'skip', 'offline run');
    else {
      mkdirSync(opts.shotsDir, { recursive: true });
      const saved: string[] = [];
      let skipped: string | null = null;
      for (const s of shotPlan(L)) {
        const r = await devPost(opts.devUrl, `/__ports/${id}/screenshot`, s.body, opts.timeoutMs);
        if (!r.ok) {
          skipped = r.why;
          if (r.unavailable) break;
          continue;
        }
        const file = join(opts.shotsDir, `${id}-${s.name}.png`);
        writeFileSync(file, Buffer.from(await r.res.arrayBuffer()));
        saved.push(file);
      }
      report.shots = saved;
      step('shots', saved.length ? 'pass' : 'skip', saved.length ? `${saved.length} screenshot(s) in ${opts.shotsDir}${skipped ? `; some failed: ${skipped}` : ''}` : `${NO_DEV}: ${skipped}`);
    }
  }

  report.pass = report.steps.every((s) => s.status !== 'fail');
  return report;
}

const MARK: Record<Status, string> = { pass: 'PASS', fail: 'FAIL', skip: 'SKIP' };

/** Compact human-readable summary. */
export function summarize(r: CheckReport, maxFindings = 12): string {
  const out = [`port:check ${r.id}${r.rev ? ` rev ${r.rev}` : ''}: ${r.pass ? 'PASS' : 'FAIL'}${r.steps.some((s) => s.status === 'skip') ? ' (some checks skipped)' : ''}`];
  for (const s of r.steps) out.push(`  ${MARK[s.status]} ${s.name.padEnd(10)} ${s.detail}`);
  const shown = r.findings.slice(0, maxFindings);
  for (const f of shown) out.push(`    ${f.allowed ? 'allowed' : '-'} [${f.key}] ${f.text.length > 220 ? `${f.text.slice(0, 220)}…` : f.text}`);
  if (r.findings.length > shown.length) out.push(`    … +${r.findings.length - shown.length} more (see the JSON report)`);
  if (r.problems) for (const p of r.problems.slice(0, maxFindings)) out.push(`    problem: ${p}`);
  if (r.allowed.keys.length) out.push(`  allowed keys: ${r.allowed.keys.join(', ')}${r.allowed.reason ? ` — ${r.allowed.reason}` : ''}${r.allowed.archived ? ' (archived port)' : ''}`);
  return out.join('\n');
}
