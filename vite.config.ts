import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { reactModules } from './services/react-runtime/modules.mjs';

const remoteLabs: Plugin = {
  name: 'whatif-lab-services',
  enforce: 'pre',
  resolveId(id, importer) {
    if (id === './labs/labModules') return this.resolve('./labs/remoteLabModules', importer);
  },
  transformIndexHtml: {
    order: 'pre',
    handler: () => [{
      tag: 'script',
      attrs: { type: 'importmap' },
      children: JSON.stringify({ imports: Object.fromEntries(Object.entries(reactModules).map(([id, name]) => [
        id, `/react-runtime/${name}.js`,
      ])) }),
      injectTo: 'head-prepend',
    }],
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'gateway' ? [remoteLabs] : [])],
  build: {
    rollupOptions: mode === 'gateway'
      ? { external: Object.keys(reactModules) }
      : { input: ['index.html', 'src/chemistry/index.html', 'src/junior/index.html'] },
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api/live': { target: 'http://127.0.0.1:8000', ws: true },
    },
  },
}));
