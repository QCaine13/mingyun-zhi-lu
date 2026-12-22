// MCP server "qimingxing-ports" over stdio: lets agents design port maps by editing
// src/content/ports/<id>.json safely. stdout carries the protocol only; logs go to stderr.
// Run: node tools/port-mcp/server.ts   (cwd-independent; env QIMINGXING_PORTS_DIR / QIMINGXING_DEV_URL)
import { realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { guideDigest } from './guide.ts';
import { TOOLS, contextFromEnv } from './tools.ts';

const log = (...a: unknown[]) => console.error('[qimingxing-ports]', ...a);

export function createServer(): McpServer {
  const server = new McpServer({ name: 'qimingxing-ports', version: '1.0.0' }, { instructions: guideDigest() });
  for (const t of TOOLS) {
    server.registerTool(
      t.name,
      {
        description: t.description,
        inputSchema: t.schema,
        annotations: { readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly, openWorldHint: false },
      },
      // context is read per call so env changes (tests) apply
      async (args: unknown) => t.run(args as Record<string, unknown>, contextFromEnv()),
    );
  }
  return server;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href;
if (isMain) {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  const ctx = contextFromEnv();
  log(`ready: ${TOOLS.length} tools, ports dir ${ctx.portsDir}, dev url ${ctx.devUrl}`);
}
