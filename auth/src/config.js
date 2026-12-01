import { z } from 'zod'

// le e confere as variaveis de ambiente uma vez so, qnd o servico sobe
// se faltar alguma o servico nem liga, melhor falhar na hora do q no meio de um cadastro
// quem valida é o zod, ele confere o tipo e o formato de cada uma
const esquema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().positive().default(3000),
  // segredo q assina o jwt, minimo 32 caracteres pra n dar pra adivinhar por força bruta
  JWT_SECRET: z.string().min(32, 'precisa ter pelo menos 32 caracteres'),
  // id do projeto no firebase (n é segredo, o front tb usa). é opcional, sem ele
  // o resto do auth funciona e so o POST /auth/firebase responde 503
  // o compose manda vazio qnd n ta no .env, e vazio conta como se n tivesse
  FIREBASE_PROJECT_ID: z
    .string()
    .optional()
    .transform((id) => id?.trim() || undefined)
    .pipe(z.string().regex(/^[a-z0-9-]{4,40}$/, 'id de projeto do firebase inválido').optional()),
  // lista de origens separada por virgula, vira um array de urls
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((lista) => lista.split(',').map((origem) => origem.trim()))
    .pipe(z.array(z.url({ protocol: /^https?$/, error: 'cada origem precisa começar com http:// ou https://' }))),
})

// safeParse n joga erro, devolve se deu certo ou a lista de problemas
const resultado = esquema.safeParse(process.env)

if (!resultado.success) {
  console.error('[auth] configuração inválida:')
  for (const problema of resultado.error.issues) {
    console.error(`  - ${problema.path.join('.')}: ${problema.message}`)
  }
  process.exit(1) // sai com erro, o motivo fica no log do docker
}

export const config = resultado.data
