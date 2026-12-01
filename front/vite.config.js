  import { defineConfig } from 'vite'
  import react from '@vitejs/plugin-react'

  // o navegador so fala com o vite na 5173 e ele repassa pro nginx
  // daí é tudo a msm origem e o cors n atrapalha
  const nginx = 'http://localhost'

  export default defineConfig({
    plugins: [react()],
    server: {
      // esses caminhos vao pro nginx q manda pro servico certo
      proxy: {
        '/auth': nginx,
        '/contas': nginx,
        '/transferencias': nginx,
        '/notificacoes': nginx,
      },
    },
  })