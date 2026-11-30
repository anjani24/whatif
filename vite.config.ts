import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      input: ['index.html', 'src/chemistry/index.html', 'src/junior/index.html'],
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api/live': { target: 'http://127.0.0.1:8000', ws: true },
    },
  },
});
