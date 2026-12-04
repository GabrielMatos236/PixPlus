import { z } from 'zod'

const esquema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().positive().default(3000),
  JWT_SECRET: z.string().min(32, 'precisa ter pelo menos 32 caracteres'),
  FIREBASE_PROJECT_ID: z
    .string()
    .optional()
    .transform((id) => id?.trim() || undefined)
    .pipe(z.string().regex(/^[a-z0-9-]{4,40}$/, 'id de projeto do firebase inválido').optional()),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((lista) => lista.split(',').map((origem) => origem.trim()))
    .pipe(z.array(z.url({ protocol: /^https?$/, error: 'cada origem precisa começar com http:// ou https://' }))),
})

const resultado = esquema.safeParse(process.env)

if (!resultado.success) {
  console.error('[auth] configuração inválida:')
  for (const problema of resultado.error.issues) {
    console.error(`  - ${problema.path.join('.')}: ${problema.message}`)
  }
  process.exit(1)
}

export const config = resultado.data
