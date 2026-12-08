import { fileURLToPath } from 'node:url'

import { createVisitor, vitePluginDisableWarnings } from '@systemcluster/lightningcss-mixins'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const dev = process.env.NODE_ENV === 'development'

export default defineConfig({
    clearScreen: false,
    server: {
        strictPort: true,
    },
    plugins: [react(), vitePluginDisableWarnings],
    build: {
        cssMinify: 'lightningcss',
        rolldownOptions: {
            input: ['index.html', 'save-export.html'],
            treeshake: true,
            output: {
                manualChunks: undefined,
                sourcemap: dev,
                format: 'es',
                esModule: true,
                minify: true,
            },
        },
    },
    css: {
        transformer: 'lightningcss',
        lightningcss: {
            visitor: createVisitor(),
        },
    },
    optimizeDeps: {
        rolldownOptions: {
            treeshake: true,
            output: {
                minify: true,
            },
        },
    },
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('src', import.meta.url)),
        },
        dedupe: ['react', 'react-dom', 'core-js'],
    },
})
