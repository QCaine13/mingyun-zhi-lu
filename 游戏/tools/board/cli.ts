// CLI wrapper around the same tool table as the MCP server (channel "cli").
//   node tools/board/cli.ts <tool> '<json-args>' [--file field=path ...] [--args-file args.json]
//   node tools/board/cli.ts list            # tool names + descriptions
// Identity: env QIMINGXING_BOARD_AGENT (an AGENTS id from registry.ts; unset = read-only; never owner).
// Board: env QIMINGXING_BOARD_DIR (default ~/.qimingxing-board).
// --file field=path puts a file's text into a string field (e.g. --file report=handback.md,
// --file text=question.md, --file brief.text=brief.md for the nested brief text).
// Exit code 1 when the tool returned an error, 2 on bad usage.
import { readFileSync } from 'node:fs';
import { AGENTS } from './registry.ts';
import { TOOLS, callTool, contextFromEnv } from './tools.ts';

function usage(): string {
  return [
    "usage: node tools/board/cli.ts <tool> ['<json-args>'] [--args-file args.json] [--file field=path ...]",
    '       node tools/board/cli.ts list',
    `       env QIMINGXING_BOARD_AGENT=${AGENTS.filter((a) => a.role !== 'owner').map((a) => a.id).join('|')} (unset = read-only), QIMINGXING_BOARD_DIR=<board dir>`,
    '',
    `tools: ${TOOLS.map((t) => t.name).join(', ')}`,
  ].join('\n');
}

async function main(argv: string[]): Promise<number> {
  const args: string[] = [];
  const files: [string, string][] = [];
  let argsFile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file' || a === '--args-file') {
      const v = argv[++i];
      if (!v) {
        console.error(`${a} needs a value`);
        return 2;
      }
      if (a === '--args-file') argsFile = v;
      else {
        const eq = v.indexOf('=');
        if (eq <= 0) {
          console.error(`--file expects field=path, got "${v}"`);
          return 2;
        }
        files.push([v.slice(0, eq), v.slice(eq + 1)]);
      }
    } else args.push(a);
  }
  const [name, json] = args;
  if (!name || name === '-h' || name === '--help') {
    console.log(usage());
    return name ? 0 : 2;
  }
  if (name === 'list') {
    for (const t of TOOLS) console.log(`${t.name}${t.readOnly ? '' : '  (write)'}\n  ${t.description}\n`);
    return 0;
  }
  let parsed: Record<string, unknown> = {};
  try {
    const readJson = (what: string, s: string): Record<string, unknown> => {
      try {
        return JSON.parse(s) as Record<string, unknown>;
      } catch (e) {
        throw new Error(`invalid JSON in ${what}: ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    if (argsFile) parsed = readJson(argsFile, readFileSync(argsFile, 'utf8'));
    if (json !== undefined) parsed = { ...parsed, ...readJson('args', json) };
    for (const [field, path] of files) {
      const body = readFileSync(path, 'utf8');
      const [head, sub] = field.split('.', 2);
      if (sub) parsed[head] = { ...((parsed[head] as object | undefined) ?? {}), [sub]: body };
      else parsed[head] = body;
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    return 2;
  }
  const res = await callTool(name, parsed, contextFromEnv(process.env, 'cli'));
  for (const c of res.content) console.log(c.text);
  return res.isError ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
