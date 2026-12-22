// MCP server "qimingxing-board" over stdio: the coordination board for the director and the
// worker tools. stdout carries the protocol only; logs go to stderr.
// Run: node tools/board/server.ts   (cwd-independent; env QIMINGXING_BOARD_AGENT, QIMINGXING_BOARD_DIR)
// Startup never creates the board directory; only a write does.
import { realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { guideDigest } from './guide.ts';
import { TOOLS, contextFromEnv } from './tools.ts';

const log = (...a: unknown[]) => console.error('[qimingxing-board]', ...a);

export function createServer(): McpServer {
  const server = new McpServer({ name: 'qimingxing-board', version: '1.0.0' }, { instructions: guideDigest() });
  for (const t of TOOLS) {
    server.registerTool(
      t.name,
      {
        description: t.description,
        inputSchema: t.schema,
        annotations: { readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly, openWorldHint: false },
      },
      // context is read per call so env changes (tests) apply; channel is always mcp
      async (args: unknown) => t.run(args as Record<string, unknown>, contextFromEnv(process.env, 'mcp')),
    );
  }
  return server;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href;
if (isMain) {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  const ctx = contextFromEnv(process.env, 'mcp');
  log(`ready: ${TOOLS.length} tools, board ${ctx.dir}, ${ctx.identityNote}`);
}
