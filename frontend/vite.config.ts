import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const configuredSiteUrl = (process.env.VITE_SITE_URL || 'https://randomvibz.com')
  .trim()
  .replace(/\/+$/, '');

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'randomvibz-canonical-meta',
      transformIndexHtml(html) {
        return html.replace(/https:\/\/randomvibz\.com/g, configuredSiteUrl);
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query'],
          'vendor-motion': ['framer-motion', 'lucide-react'],
          'vendor-three': ['three'],
        },
      },
    },
  },
});