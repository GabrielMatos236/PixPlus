import { z } from 'zod'
import { ErroHttp } from '../erros.js'

// confere os dois digitos verificadores do cpf (regra oficial da receita)
// o front tem uma copia dessa conta so pra avisar na hora, mas quem vale é essa aqui
export function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf)) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false // tudo igual tipo 000.000.000-00, 111... passa na conta mas é invalido

  const digitos = cpf.split('').map(Number)
  // multiplica cada digito por um peso q vai diminuindo, soma tudo e tira o resto da divisão por 11
  const calcularDigito = (quantidade) => {
    let soma = 0
    for (let i = 0; i < quantidade; i++) soma += digitos[i] * (quantidade + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }

  return calcularDigito(9) === digitos[9] && calcularDigito(10) === digitos[10]
}

// msg pra campo q n veio ou veio com tipo errado (ex numero no lugar de texto)
// sem isso o zod responde em ingles "Invalid input: expected string, received undefined\"
const texto = (campo) => z.string({ error: `${campo} é obrigatório e deve ser texto` })

// os msm campos valem no cadastro com senha e no primeiro acesso pelo firebase
// o zod ja limpa os dados (trim, minusculo no e-mail, tira ponto do cpf) alem de validar
export const campoNome = texto('nome').trim().min(2, 'nome muito curto').max(100, 'nome muito longo')
const campoEmail = texto('email').trim().toLowerCase().pipe(z.email('e-mail inválido'))
const campoCpf = texto('cpf')
  .transform((cpf) => cpf.replace(/\D/g, '')) // aceita com ou sem pontos e traço
  .refine(cpfValido, 'cpf inválido')

const corpoObjeto = { error: 'o corpo precisa ser um objeto JSON' }

// regras do corpo do POST /auth/cadastro
export const esquemaCadastro = z.object({
  nome: campoNome,
  email: campoEmail,
  cpf: campoCpf,
  senha: texto('senha')
    .min(8, 'a senha precisa ter pelo menos 8 caracteres')
    .max(128, 'a senha pode ter no máximo 128 caracteres'),
}, corpoObjeto)

export const esquemaLogin = z.object({
  email: campoEmail,
  senha: texto('senha').min(1, 'informe a senha').max(128, 'senha muito longa'),
}, corpoObjeto)

// POST /auth/firebase. nome e cpf so sao usados no primeiro acesso, por isso optional
export const esquemaFirebase = z.object({
  idToken: texto('idToken').min(1, 'informe o idToken').max(5000, 'idToken muito longo'),
  nome: campoNome.optional(),
  cpf: campoCpf.optional(),
}, corpoObjeto)

// roda o esquema no corpo. se der problema junta td numa lista { campo, mensagem } e joga 400
// se der certo devolve os dados ja limpos pelo zod
export function validar(esquema, corpo) {
  // no express 5 uma requisição sem corpo chega com req.body undefined, por isso o ?? {}
  const validacao = esquema.safeParse(corpo ?? {})
  if (!validacao.success) {
    const detalhes = validacao.error.issues.map((problema) => ({
      campo: problema.path.join('.'),
      mensagem: problema.message,
    }))
    throw new ErroHttp(400, 'dados inválidos', detalhes)
  }
  return validacao.data
}
