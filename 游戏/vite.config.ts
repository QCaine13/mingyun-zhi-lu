import { defineConfig } from 'vite';
import { portsPlugin } from './tools/vitePortsPlugin.ts';
import { seaPlugin } from './tools/viteSeaPlugin.ts';
import { worldPlugin } from './tools/viteWorldPlugin.ts';
import { aiPlugin } from './tools/viteAiPlugin.ts';

// Host/port come from the CLI flags in package.json ("dev"); the ports/sea APIs are dev-server only.
export default defineConfig({
  // the economy lives next to this folder (../世界)
  server: { fs: { allow: ['..'] } },
  plugins: [portsPlugin(), seaPlugin(), worldPlugin(), aiPlugin()],
});
