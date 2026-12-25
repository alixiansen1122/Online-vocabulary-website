import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['.cache/**', '.wrangler/**', 'dist', 'dist-spa', 'dist-tencent', 'release/**', 'android/**']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  { files: ["build/**/*.js", "scripts/**/*.{js,mjs}", "vite.config.js"], languageOptions: { globals: globals.node } },
  { files: ["cloudbase/afdian/**/*.js"], languageOptions: { sourceType: "commonjs", globals: globals.node } },
  {
    files: ["app/layout.jsx"],
    rules: { "react-refresh/only-export-components": ["error", { allowExportNames: ["viewport", "generateMetadata"] }] },
  },
])
