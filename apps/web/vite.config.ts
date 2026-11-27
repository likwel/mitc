import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Seul le port est lu : le reste du .env (secrets) n'entre jamais dans le bundle.
  const apiPort = loadEnv(mode, root, 'API_').API_PORT ?? '4100';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5180,
      strictPort: true,
      // 127.0.0.1 et non « localhost », qui peut se résoudre en ::1.
      proxy: { '/api': `http://127.0.0.1:${apiPort}` },
    },
    test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
  };
});
