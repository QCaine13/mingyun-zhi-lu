// npm run prop:check -- <id>     one definition (src/content/props/<id>.json)
// npm run prop:check -- --all    every definition
// Offline checks (§3.7 checks 1-6 + atlases, declared budget, ports using the type; 2-5 build the
// geometry in node); the live checks 7-9 are listed as NOT IMPLEMENTED and never count as passed.
// Details print in Chinese; --en prints them in English (the JSON report always has both).
// Exit code 0 only if every implemented check passed. env: QIMINGXING_PROPS_DIR, QIMINGXING_PORTS_DIR.
import { checkProp, listPropFiles, summarize } from './check.ts';

function main(argv: string[]): number {
  const all = argv.includes('--all');
  const lang = argv.includes('--en') ? 'en' : 'zh';
  const ids = argv.filter((a) => !a.startsWith('--'));
  if (argv.includes('--help') || argv.includes('-h') || (!all && ids.length !== 1)) {
    console.log('usage: npm run prop:check -- <id> | --all  [--en: details in English]   (env QIMINGXING_PROPS_DIR, QIMINGXING_PORTS_DIR)');
    return all || ids.length === 1 ? 0 : 2;
  }
  if (!all) {
    const r = checkProp(ids[0]);
    console.log(summarize(r, 20, lang));
    return r.pass ? 0 : 1;
  }
  const list = listPropFiles();
  let bad = 0;
  for (const id of list) {
    const r = checkProp(id);
    if (!r.pass) bad++;
    const failed = r.steps.filter((s) => s.status === 'fail').map((s) => s.name);
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${id.padEnd(22)} ${failed.length ? `failed: ${failed.join(', ')}` : 'offline checks clean'}`);
    if (!r.pass) console.log(summarize(r, 20, lang).split('\n').slice(1).join('\n'));
  }
  console.log(`${list.length - bad}/${list.length} prop definitions pass the offline checks; geometry checks 2-5 ran (parts definitions; code builders skipped); live checks 7-9 are not implemented and not counted as passed`);
  return bad ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
