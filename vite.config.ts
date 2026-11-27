import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // le sagome dei 42 territori (≈140 KB) servono già nella home: un unico bundle da ~190 KB compressi
  build: { chunkSizeWarningLimit: 800 },
});
