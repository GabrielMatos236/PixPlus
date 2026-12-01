import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

// config do eslint, ele aponta erro e codigo esquisito no "npm run lint"
export default defineConfig([
  globalIgnores(['dist']), // dist é o build, n tem pq analisar
  {
    files: ['**/*.{js,jsx}'],
    // regras recomendadas do js e do react hooks, tipo reclamar se faltar dependencia no useEffect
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
])
