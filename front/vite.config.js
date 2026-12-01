  import { defineConfig } from 'vite'
  import react from '@vitejs/plugin-react'

  // o navegador so fala com o vite (porta 5173) e ele repassa as chamadas pro nginx
  // assim pro navegador é tudo a msm origem e o cors n atrapalha
  const nginx = 'http://localhost'

  export default defineConfig({
    plugins: [react()],
    server: {
      // tudo q comeca com esses caminhos vai pro nginx, q dps manda pro servico certo
      proxy: {
        '/auth': nginx,
        '/contas': nginx,
        '/transferencias': nginx,
        '/notificacoes': nginx,
      },
    },
  })