import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // MediaPipe WASM requires excludeoptimization
  optimizeDeps: {
    exclude: ['@mediapipe/tasks-vision'],
  },
  server: {
    // SharedArrayBuffer required by MediaPipe GPU delegate
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
