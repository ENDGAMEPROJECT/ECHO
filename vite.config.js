import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  /* A RELATIVE base by default, so a build runs from wherever it is served:
     a subdirectory, a USB stick, or embedded by a platform that mounts it at a
     path it chooses. An absolute base is baked into the bundle — the router's
     basename and every asset URL — so a build made for one path renders a
     blank page anywhere else.

     The GitHub Pages deploy still sets VITE_BASE_PATH=/ECHO/, which keeps that
     site exactly as it was. */
  base: process.env.VITE_BASE_PATH || './',
});
