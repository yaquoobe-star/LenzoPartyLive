import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';
import path from 'path';
import { defineConfig } from 'vite';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      // Agora's official WebRTC SDK (vendor-agora) is ~1.55 MB minified as a single upstream bundle.
      chunkSizeWarningLimit: 1650,
      rolldownOptions: {
        onwarn(warning, defaultHandler) {
          // Third-party svgaplayerweb ships a prebuilt bundle containing eval; suppress only that vendor warning.
          if (
            warning.code === 'EVAL' &&
            (warning.id?.includes('svgaplayerweb') ||
              warning.loc?.file?.includes('svgaplayerweb') ||
              warning.message?.includes('svgaplayerweb'))
          ) {
            return;
          }
          defaultHandler(warning);
        },
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor-agora', test: /node_modules[\\/]agora-rtc-sdk-ng/ },
              { name: 'vendor-firebase', test: /node_modules[\\/](?:firebase|@firebase)[\\/]/ },
              { name: 'vendor-motion', test: /node_modules[\\/](?:framer-motion|motion)[\\/]/ },
              { name: 'vendor-icons', test: /node_modules[\\/]lucide-react[\\/]/ },
              { name: 'vendor-svga', test: /node_modules[\\/]svgaplayerweb[\\/]/ },
              { name: 'vendor-capacitor', test: /node_modules[\\/]@capacitor[\\/]/ },
              { name: 'vendor-react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
