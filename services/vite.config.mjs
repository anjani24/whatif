import react from '@vitejs/plugin-react';
import { defineConfig, esmExternalRequirePlugin } from 'vite';
import { reactModules } from './react-runtime/modules.mjs';

const entries = {
  circuit: 'src/labs/entries/circuit.ts',
  chemistry: 'src/chemistry/ChemistryWorkshop.tsx',
  physics: 'src/labs/entries/physics.ts',
  junior: 'src/junior/JuniorLab.tsx',
};

export default defineConfig(({ mode }) => {
  if (mode === 'runtime') return {
    publicDir: false,
    build: {
      outDir: 'dist-runtime',
      rollupOptions: {
        input: Object.fromEntries(Object.values(reactModules).map((name) => [
          name, `services/react-runtime/${name}.mjs`,
        ])),
        preserveEntrySignatures: 'strict',
        output: { entryFileNames: '[name].js' },
      },
    },
  };

  const input = entries[mode];
  if (!input) throw new Error(`Unknown WhatIf lab build: ${mode}`);
  return {
    base: `/${mode}/module/`,
    plugins: [react(), esmExternalRequirePlugin({ external: Object.keys(reactModules) })],
    publicDir: false,
    build: {
      outDir: 'dist-lab',
      cssCodeSplit: false,
      rollupOptions: {
        input: { lab: input },
        preserveEntrySignatures: 'strict',
        output: {
          entryFileNames: 'lab.js',
          assetFileNames: (asset) => asset.names.some((name) => name.endsWith('.css'))
            ? 'lab.css' : 'assets/[name]-[hash][extname]',
        },
      },
    },
  };
});
