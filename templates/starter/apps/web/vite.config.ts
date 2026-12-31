import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { renderPublicMetadata } from './public-metadata';

export default defineConfig({
  plugins: [react(), tailwind(),{name:'project-public-metadata',transformIndexHtml:html=>renderPublicMetadata(html)}],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
