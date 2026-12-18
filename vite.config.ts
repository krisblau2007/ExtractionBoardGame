import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { dataEditor } from './editor/server';

// The data editor (http://localhost:5173/editor) only exists in `npm run dev`. The build only includes index.html,
// so the editor folder is never published.
export default defineConfig({ plugins: [react(), dataEditor()] });
