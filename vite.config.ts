import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // VITE_EMBED_BANK=true solo para la build local de contingencia (sin internet).
  // La build pública (Vercel) usa el stub vacío: las respuestas no viajan al navegador.
  const embed = env.VITE_EMBED_BANK === 'true' || mode === 'test' || mode === 'offline';
  return {
    // GitHub Pages sirve el sitio en /retobunuelo/: el workflow pasa VITE_BASE.
    base: mode === 'offline' ? '/' : env.VITE_BASE || '/',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@bank': fileURLToPath(new URL(embed ? './src/content/bank/index.ts' : './src/content/bank-stub.ts', import.meta.url)),
      },
    },
    server: { host: true, port: 5173 },
    preview: { host: true, port: 4173 },
    build: { target: 'es2020', chunkSizeWarningLimit: 1500, outDir: mode === 'offline' ? 'dist-offline' : 'dist' },
    test: {
      include: ['tests/unit/**/*.test.ts'],
      environment: 'node',
      testTimeout: 30000,
    },
  } as any;
});
