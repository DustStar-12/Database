import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@project/components': fileURLToPath(new URL('./packages/components', import.meta.url)) } },
  build: { outDir: 'dist' }
});
