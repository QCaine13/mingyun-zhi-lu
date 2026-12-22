import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { climateFindings, type ClimateFact } from './climate-check.ts';
import { loadWorld, OUTPUT_DIR } from './load.ts';
import { checkNavigation, type RouteFact } from './navigation-check.ts';
import { checkFine, checkPhaseTwo, type PhaseTwoFacts } from './phase-two-check.ts';
import { topologyFindings, type Finding, type TopologyFacts } from './topology-check.ts';
import type { Manifest } from '../../src/world/assets.ts';
import { windAt, doldrumsAt } from '../../src/world/flow.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPORT = join(OUTPUT_DIR, 'check.json');
const args = process.argv.slice(2);
if (args.some(argument => argument !== '--rebuild')) throw new Error('Usage: npm run world:check -- [--rebuild]');

function rebuild(original: Manifest): Finding {
  const directory = mkdtempSync(join(OUTPUT_DIR, 'rebuild-'));
  try {
    const python = join(HERE, '.venv', 'bin', 'python');
    const run = spawnSync(python, ['-B', join(HERE, 'build.py'), '--out', directory], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(run.error?.message ?? run.stderr.trim());
    const result = loadWorld(directory);
    const rebuilt = result.manifest;
    const names = Object.keys(original.layers);
    const fine = checkFine(result.world, rebuilt, directory);
    const pass = names.length === Object.keys(rebuilt.layers).length
      && rebuilt.fine?.sha256 === original.fine?.sha256 && rebuilt.fine?.storedBytes === original.fine?.storedBytes
      && fine.findings.filter(finding => finding.id !== 'fine-load-time').every(finding => finding.pass)
      && JSON.stringify(original.grid) === JSON.stringify(rebuilt.grid)
      && names.every(name => {
        const a = original.layers[name], b = rebuilt.layers[name];
        return b && a.sha256 === b.sha256 && a.encoding === b.encoding && a.scale === b.scale
          && JSON.stringify(a.dimensions) === JSON.stringify(b.dimensions)
          && JSON.stringify(a.grid) === JSON.stringify(b.grid);
      });
    return { id: 'rebuild', pass, detail: pass ? `重建内容哈希 ${names.length}/${names.length} 基础层及全部细层索引一致` : '重建内容或格式不同' };
  } catch (error) {
    return { id: 'rebuild', pass: false, detail: error instanceof Error ? error.message : String(error) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function main(): boolean {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const start = performance.now();
  const { world, assetBytes, manifest } = loadWorld();
  const loadMs = performance.now() - start;
  const facts: TopologyFacts & { climate: ClimateFact[]; routes: RouteFact[]; phase2: PhaseTwoFacts } = JSON.parse(
    readFileSync(new URL('./facts.json', import.meta.url), 'utf8'),
  );
  const anchor = facts.points.find(point => point.id === 'indian-deep');
  if (!anchor) throw new Error('Missing independent main-ocean anchor');
  const navigation = checkNavigation(world, facts.routes, anchor.at);
  const phaseTwo = checkPhaseTwo(world, facts.phase2, anchor.at);
  const fine = checkFine(world, manifest);
  const findings = [...topologyFindings(world, facts), ...climateFindings(world, facts.climate),
    ...navigation.findings, ...phaseTwo.findings, ...fine.findings];
  findings.push({ id: 'world-load-time', pass: loadMs <= 500, detail: `世界数据加载 ${loadMs.toFixed(1)} ms` });

  const date = { month: 1, day: 16 };
  const west = windAt(world, [-180.000001, 12], date);
  const east = windAt(world, [180.000001, 12], date);
  findings.push({
    id: 'interpolated-seam', pass: Math.hypot(west.east - east.east, west.north - east.north) < 1e-4
      && doldrumsAt(world, -180, date) === doldrumsAt(world, 180, date),
    detail: '气候插值跨 180° 连续',
  });
  if (args.includes('--rebuild')) findings.push(rebuild(manifest));

  const passed = findings.filter(finding => finding.pass).length;
  const applied = world.overrides.filter(override => override.cells.length);
  const waterCorrections = JSON.parse(readFileSync(new URL('../../src/content/world/water-corrections.json', import.meta.url), 'utf8')) as
    Record<string, { id: string; label: string }[]>;
  console.log(`世界层 v${manifest.version} · ${world.grid.width} × ${world.grid.height} · ${assetBytes} 字节 · 加载 ${loadMs.toFixed(1)} ms`);
  console.log(`验收 ${passed}/${findings.length} · 航线 ${navigation.measurements.length} 次，中位数 ${navigation.typicalMs.toFixed(1)} ms，最慢 ${navigation.worstMs.toFixed(1)} ms`);
  console.log(`第二阶段港间航线 ${phaseTwo.measurements.length} 次，中位数 ${phaseTwo.typicalMs.toFixed(1)} ms，最慢 ${phaseTwo.worstMs.toFixed(1)} ms`);
  console.log(`细层瓦片加载中位 ${fine.typicalMs.toFixed(2)} ms，最慢 ${fine.worstMs.toFixed(2)} ms`);
  for (const finding of findings) if (!finding.pass) console.error(`FAIL ${finding.id} · ${finding.detail}`);
  for (const id of ['monsoon', 'doldrums', 'polar-ice', 'port-roster', 'port-ceuta', 'wave-one-coverage', 'fine-files', 'rebuild']) {
    const finding = findings.find(item => item.id === id);
    if (finding?.pass) console.log(finding.detail);
  }
  const adjusted = Object.values(waterCorrections).flat();
  console.log(`生效修正 ${applied.length + adjusted.length} 条`);
  for (const item of applied) console.log(`修正 ${item.label} · ${item.surface} · ${item.cells.length} 格`);
  for (const item of adjusted) console.log(`修正 ${item.label} · ${item.id}`);
  writeFileSync(REPORT, JSON.stringify({
    version: manifest.version, assetBytes, loadMs, findings, overrides: applied, waterCorrections,
    phaseTwo, fine,
    routes: navigation.measurements, typicalRouteMs: navigation.typicalMs, worstRouteMs: navigation.worstMs,
  }, null, 2) + '\n');
  console.log('JSON 报告 tools/world/preview-output/check.json');
  return passed === findings.length;
}

try {
  process.exitCode = main() ? 0 : 1;
} catch (error) {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`FAIL 资产或配置 · ${detail}`);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(REPORT, JSON.stringify({ error: detail }, null, 2) + '\n');
  process.exitCode = 1;
}
