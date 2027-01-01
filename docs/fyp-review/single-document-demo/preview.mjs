// Run with frontend as the current directory. Keep the normal dev proxy unchanged.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(path.resolve('package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')));
process.env.VITE_API_BASE = '/api/v1';
export const server = await createServer({
  envFile: false,
  server: {
    host: '127.0.0.1',
    port: 5194,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:8194', changeOrigin: true } },
  },
});
await server.listen();
server.printUrls();
