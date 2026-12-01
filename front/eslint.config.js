import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

// config do eslint, q é o q aponta erro e codigo esquisito qnd roda "npm run lint"
export default defineConfig([
  globalIgnores(['dist']), // dist é o build gerado, n tem pq analisar
  {
    files: ['**/*.{js,jsx}'],
    // regras recomendadas do js + as do react hooks (ex reclama se faltar dependencia no useEffect)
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
