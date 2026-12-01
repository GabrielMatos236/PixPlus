import { z } from 'zod'

// le e confere as variaveis de ambiente uma vez so qnd o servico sobe e se não tiver certo nem sobe
const esquema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().positive().default(3000),
  // o msm segredo do auth pra conferir se o jwt é de vdd
  JWT_SECRET: z.string().min(32, 'precisa ter pelo menos 32 caracteres'),
  // endereço do contas na rede do compose, o docker resolve o nome "contas"
  // o transform tira a barra do fim pra n ficar // na url
  CONTAS_URL: z
    .url({ protocol: /^https?$/ })
    .default('http://contas:3000')
    .transform((url) => url.replace(/\/+$/, '')),
  // lista de origens separada por virgula -> array de urls
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((lista) => lista.split(',').map((origem) => origem.trim()))
    .pipe(z.array(z.url({ protocol: /^https?$/, error: 'cada origem precisa começar com http:// ou https://' }))),
})

const resultado = esquema.safeParse(process.env)

if (!resultado.success) {
  console.error('[transferencias] configuração inválida:')
  for (const problema of resultado.error.issues) {
    console.error(`  - ${problema.path.join('.')}: ${problema.message}`)
  }
  process.exit(1) // aqui sai o erro e o motivo fica no log do docker
}

export const config = resultado.data