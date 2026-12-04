  import { defineConfig } from 'vite'
  import react from '@vitejs/plugin-react'

  const nginx = 'http://localhost'

  export default defineConfig({
    plugins: [react()],
    server: {
      proxy: {
        '/auth': nginx,
        '/contas': nginx,
        '/transferencias': nginx,
        '/notificacoes': nginx,
      },
    },
  })