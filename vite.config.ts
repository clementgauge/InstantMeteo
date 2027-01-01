import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'recharts',
      'lucide-react',
      'leaflet',
      'maplibre-gl',
      'qrcode.react',
    ],
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    hmr: false,
    ws: false,
    watch: {
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        '**/.bun/**',
        '**/dist/**',
        '**/data/**',
        '/proc/**',
        '/root/.bun/**',
        /[\\/]\.bun[\\/]/,
        /[\\/]dist(?:[\\/]|$)/,
        /[\\/]data(?:[\\/]|$)/,
      ],
    },
  },
  build: {
    sourcemap: false,
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
  },
});
