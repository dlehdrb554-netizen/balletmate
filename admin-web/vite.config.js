import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(async ({ mode }) => ({ plugins: [react(), ...(mode === 'demo' ? [(await import('./test/demo.js')).default()] : [])], test: { testTimeout: 30000 } }));
