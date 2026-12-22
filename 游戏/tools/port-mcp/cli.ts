// CLI wrapper around the same tool table as the MCP server (no protocol).
//   node tools/port-mcp/cli.ts <tool> '<json-args>' [--out file.png]
//   node tools/port-mcp/cli.ts <tool> --args-file args.json [--out file.png]
//   node tools/port-mcp/cli.ts apply_ops '{"id":"x"}' --ops-file ops.json   # ops: [...] or {"ops": [...]}
//   node tools/port-mcp/cli.ts list            # tool names + descriptions
// Text blocks go to stdout; image blocks are saved to --out (or a temp file whose path is printed).
// Exit code 1 when the tool returned an error.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOOLS, callTool, contextFromEnv } from './tools.ts';

function usage(): string {
  return [
    "usage: node tools/port-mcp/cli.ts <tool> ['<json-args>' | --args-file args.json] [--ops-file ops.json] [--out file.png]",
    '       --ops-file (apply_ops): a JSON array of ops, or {"ops": [...]}; merged into the args as "ops"',
    '       node tools/port-mcp/cli.ts list',
    '',
    `tools: ${TOOLS.map((t) => t.name).join(', ')}`,
  ].join('\n');
}

async function main(argv: string[]): Promise<number> {
  const args = [...argv];
  const flag = (name: string): string | undefined | null => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v ?? null;
  };
  const out = flag('--out');
  const argsFile = flag('--args-file');
  const opsFile = flag('--ops-file');
  for (const [n, v] of [['--out', out], ['--args-file', argsFile], ['--ops-file', opsFile]] as const)
    if (v === null) {
      console.error(`${n} needs a file path`);
      return 2;
    }
  const [name, json] = args;
  if (!name || name === '-h' || name === '--help') {
    console.log(usage());
    return name ? 0 : 2;
  }
  if (name === 'list') {
    for (const t of TOOLS) console.log(`${t.name}\n  ${t.description}\n`);
    return 0;
  }
  const readJson = (what: string, text: string): unknown => {
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new Error(`invalid JSON in ${what}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  let parsed: unknown = {};
  try {
    if (argsFile) parsed = readJson(argsFile, readFileSync(argsFile, 'utf8'));
    if (json !== undefined) parsed = { ...(parsed as object), ...(readJson('args', json) as object) };
    if (opsFile) {
      const o = readJson(opsFile, readFileSync(opsFile, 'utf8'));
      const ops = Array.isArray(o) ? o : (o as { ops?: unknown }).ops;
      if (!Array.isArray(ops)) throw new Error(`${opsFile} must hold a JSON array of ops or {"ops": [...]}`);
      parsed = { ...(parsed as object), ops };
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    return 2;
  }
  const res = await callTool(name, parsed, contextFromEnv());
  let images = 0;
  for (const c of res.content) {
    if (c.type === 'text') console.log(c.text);
    else {
      const ext = c.mimeType === 'image/png' ? 'png' : 'bin';
      let file = out ?? undefined;
      if (file && images > 0) file = file.replace(/(\.\w+)?$/, `-${images}$1`);
      file ??= join(mkdtempSync(join(tmpdir(), 'port-mcp-')), `${name}.${ext}`);
      writeFileSync(file, Buffer.from(c.data, 'base64'));
      console.log(`[image ${c.mimeType} saved to ${file}]`);
      images++;
    }
  }
  return res.isError ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
