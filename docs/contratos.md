# Contratos das rotas

Cada serviço documenta aqui as próprias rotas. Mudou a rota, muda este arquivo no mesmo PR.

Regras: dinheiro em centavos (inteiro), rotas em minúsculas, rotas `/interno/...` só entre serviços (o nginx não expõe).

Entrada inválida (Auth, Contas e Transferências): texto com o caractere nulo `\u0000`, no corpo ou na query string, devolve 400 `dados inválidos: o texto não pode ter o caractere nulo (\u0000)`. Caminho com `%` inválido (ex.: `/transferencias/%ZZ`) devolve 400 `caminho inválido`.

Modelo para cada rota:

```
### POST /auth/login
- Autenticação: não
- Corpo: `{ "email": "string", "senha": "string" }`
- Resposta 200: `{ "token": "string" }`
  - JWT HS256 com validade de 1 hora; o conteúdo leva só `sub` (id do usuário), `iat` e `exp`
  - Os outros serviços conferem o token localmente com o mesmo `JWT_SECRET`, mandado no cabeçalho `Authorization: Bearer <token>`
- Erros: 400 (dados inválidos), 401 (e-mail ou senha incorretos; mesma resposta para e-mail inexistente e senha errada)
```

## Auth

Formato de erro de todos os endpoints: `{ "erro": "mensagem" }`. Erros de validação trazem também `"detalhes": [{ "campo": "...", "mensagem": "..." }]`.

### GET /auth/saude
- Autenticação: não
- Resposta 200: `{ "servico": "auth", "banco": true }`

### POST /auth/cadastro
- Autenticação: não
- Corpo: `{ "nome": "string", "email": "string", "cpf": "string", "senha": "string" }`
  - `nome`: 2 a 100 caracteres
  - `email`: e-mail válido; é guardado em minúsculas
  - `cpf`: com ou sem pontuação; dígitos verificadores conferidos
  - `senha`: 8 a 128 caracteres; guardada só como hash argon2id
- Resposta 201: `{ "id": "uuid", "nome": "string", "email": "string", "criado_em": "data ISO" }`
- Erros: 400 (dados inválidos ou JSON malformado), 409 (e-mail ou cpf já cadastrado)

### POST /auth/login
- Autenticação: não
- Corpo: `{ "email": "string", "senha": "string" }`
- Resposta 200: `{ "token": "string" }`
  - JWT HS256 com validade de 1 hora; o conteúdo leva só `sub` (id do usuário), `iat` e `exp`
  - Os outros serviços conferem o token localmente com o mesmo `JWT_SECRET`, mandado no cabeçalho `Authorization: Bearer <token>`
- Erros: 400 (dados inválidos), 401 (e-mail ou senha incorretos; mesma resposta para e-mail inexistente e senha errada)

### POST /auth/firebase
- Autenticação: não (quem autentica é o Firebase)
- Troca o token do Firebase (login com Google ou com e-mail e senha do Firebase) pelo nosso JWT
- Corpo: `{ "idToken": "string", "nome": "string (opcional)", "cpf": "string (opcional)" }`
  - `idToken`: o que o SDK do Firebase devolve depois do login (`await usuario.getIdToken()`)
  - `nome` e `cpf`: só no primeiro acesso, mesmas regras do cadastro. No login com Google, o nome vem do Google se não for mandado
- Resposta 200 (já tinha entrado antes) ou 201 (primeiro acesso, usuário criado): `{ "token": "string" }`, o mesmo JWT do `POST /auth/login`
- E-mail confirmado: o token só sai se o token do Firebase vier com `email_verified = true`. No primeiro acesso (o cadastro, que acontece antes de a pessoa clicar no link), o usuário é criado do mesmo jeito, mas a resposta é 201 com `{ "token": null }`. Depois disso, enquanto o e-mail não for confirmado, a resposta é 403
- Erros:
  - 400: dados inválidos
  - 401: `token do firebase inválido ou expirado`
  - 403: `confirme seu e-mail antes de entrar` (usuário já existe, mas o e-mail ainda não foi confirmado no Firebase)
  - 409: `e-mail já cadastrado` (o e-mail já tem cadastro com senha; as contas não são ligadas) ou `cpf já cadastrado`
  - 422: `complete o cadastro`, com `detalhes` dizendo o que falta (`nome`, `cpf` ou os dois). O front mostra a tela de completar cadastro e manda de novo com o mesmo `idToken`; ou `a conta do firebase precisa ter e-mail`
  - 503: `firebase indisponível, tente de novo` (o Auth não conseguiu falar com o Google) ou `login pelo firebase não configurado no servidor` (falta `FIREBASE_PROJECT_ID`)
- Quem entra pelo Firebase não tem senha no Auth: `POST /auth/login` responde 401 para esse e-mail

**`POST /auth/cadastro` e `POST /auth/login` continuam**, mas o front usa o Firebase. Os dois ficam para os testes de carga e o seed: o k6 não pode fazer milhares de logins no Firebase.

### GET /auth/eu
- Autenticação: sim, `Authorization: Bearer <token>`
- Resposta 200: `{ "id": "uuid", "nome": "string", "email": "string", "criado_em": "data ISO" }`
- Erros: 401 (`token ausente`, `token inválido` ou `token expirado`), 404 (usuário do token não existe mais)

## Contas

Formato de erro igual ao do Auth: `{ "erro": "mensagem" }`, e erros de validação trazem `"detalhes"`.
Rotas com autenticação usam `Authorization: Bearer <token>` e respondem 401 (`token ausente`, `token inválido` ou `token expirado`).
Valores sempre em centavos (inteiro).
Cada usuário tem **no máximo uma conta ativa**. Quem encerra a conta pode abrir outra; a encerrada continua com saldo e extrato acessíveis, mas não aceita depósito, troca de chave nem Pix. A chave pix é gravada e buscada sem espaços nas pontas e em minúsculas (`" Maria@Pix "` vira `maria@pix`), e só precisa ser única entre as contas ativas: a chave de uma conta encerrada pode ser usada de novo.
Id de conta que não é UUID responde como conta inexistente (404).
Toda resposta com uma conta traz `encerrada_em`: `null` enquanto a conta está ativa, a data ISO depois de encerrada.

### GET /contas/saude
- Autenticação: não
- Resposta 200: `{ "servico": "contas", "banco": true }`

### POST /contas
- Autenticação: sim
- Corpo: `{ "chave_pix": "string" }` (1 a 140 caracteres, depois de normalizada)
- Resposta 201: `{ "id": "uuid", "usuario_id": "uuid", "chave_pix": "string", "criada_em": "data ISO", "encerrada_em": null }`
- Erros: 400 (dados inválidos), 401, 409 (`chave pix já cadastrada`, se outra conta ativa usa a chave, ou `você já tem uma conta`, se o usuário já tem uma conta ativa)

### GET /contas/minha
- Autenticação: sim
- A conta ativa de quem está logado. É por ela que o front descobre o id da conta.
- Resposta 200: `{ "id": "uuid", "usuario_id": "uuid", "chave_pix": "string", "criada_em": "data ISO", "encerrada_em": null }`
- Erros: 401, 404 (`você ainda não tem conta`, também depois de encerrar a conta e antes de abrir outra)

### GET /contas/{id}
- Autenticação: sim
- Funciona também para conta encerrada (o usuário continua vendo as contas antigas dele)
- Resposta 200: `{ "id": "uuid", "usuario_id": "uuid", "chave_pix": "string", "criada_em": "data ISO", "encerrada_em": "data ISO" ou null }`
- Erros: 401, 403 (conta de outro usuário), 404 (conta não encontrada)

### POST /contas/{id}/depositos
- Autenticação: sim
- Corpo: `{ "valor": 1000 }` (inteiro maior que zero, no máximo 100000000 = R$ 1.000.000,00)
- Resposta 201: `{ "id": "uuid", "conta_id": "uuid", "tipo": "credito", "valor": 1000, "transferencia_id": null, "criado_em": "data ISO" }`
- Erros: 400, 401, 403, 404, 422 (`conta encerrada`)

### GET /contas/{id}/saldo
- Autenticação: sim
- Funciona também para conta encerrada
- Resposta 200: `{ "conta_id": "uuid", "saldo": 1000 }` (soma dos créditos menos soma dos débitos)
- Erros: 401, 403, 404

### GET /contas/{id}/extrato?pagina=1&limite=20&tipo=credito
- Autenticação: sim
- Funciona também para conta encerrada
- `pagina` a partir de 1 (padrão 1); `limite` de 1 a 100 (padrão 20); `tipo` opcional, `credito` ou `debito` (sem `tipo`, vêm todos). `total` e `paginas` contam só o que passou no filtro
- Resposta 200: `{ "lancamentos": [{ "id", "tipo", "valor", "transferencia_id", "criado_em", "contraparte" }], "total": 0, "pagina": 1, "limite": 20, "paginas": 0 }`, do mais novo para o mais antigo
- `contraparte`: chave Pix **atual** da outra conta do Pix (quem mandou, num crédito; quem recebeu, num débito). `null` no depósito. Sai do lançamento de tipo oposto com o mesmo `transferencia_id`, no próprio banco de Contas
- Erros: 400 (inclui `tipo` diferente de `credito` e `debito`), 401, 403, 404

### GET /contas/{id}/resumo
- Autenticação: sim
- Funciona também para conta encerrada
- Somas em centavos, no fuso de Brasília: as de hoje e as de cada um dos últimos 6 meses, do mais antigo ao atual (mês sem movimento vem com zero)
- Resposta 200: `{ "hoje": { "entradas": 0, "saidas": 0 }, "meses": [{ "mes": "2026-06", "entradas": 0, "saidas": 0 }, ...] }` (sempre 6 itens em `meses`)
- Erros: 400, 401, 403, 404

### PATCH /contas/{id}
- Autenticação: sim
- Troca a chave pix da conta. A chave nova passa pela mesma normalização do cadastro
- Corpo: `{ "chave_pix": "string" }` (1 a 140 caracteres, depois de normalizada)
- Resposta 200: `{ "id": "uuid", "usuario_id": "uuid", "chave_pix": "string", "criada_em": "data ISO", "encerrada_em": null }`
- Erros: 400 (dados inválidos), 401, 403, 404, 409 (`chave pix já cadastrada`), 422 (`conta encerrada`)

### DELETE /contas/{id}
- Autenticação: sim
- Encerra a conta. Nada é apagado: a conta ganha `encerrada_em` e os lançamentos continuam no extrato. Depois disso ela não aparece mais em `GET /contas/minha`, não recebe Pix (a chave deixa de ser encontrada) e o usuário pode abrir outra conta
- Só encerra com saldo zero. O saldo é conferido com a conta travada (`FOR UPDATE`): depósito ou Pix que chega durante o encerramento ou entra antes (e aí o encerramento responde 422) ou é recusado depois (`conta encerrada`)
- Resposta 200: `{ "id": "uuid", "usuario_id": "uuid", "chave_pix": "string", "criada_em": "data ISO", "encerrada_em": "data ISO" }`
- Erros: 401, 403, 404, 422 (`conta só pode ser encerrada com saldo zero` ou `conta encerrada`, se ela já estava encerrada)

### GET /interno/contas?chave=... ou ?usuario_id=...
- Só entre serviços (usada por Transferências)
- Exatamente um dos dois: `chave` acha a conta de destino de um Pix (normalizada como no cadastro); `usuario_id` acha a conta de origem (a do usuário logado)
- Resposta 200: `{ "id": "uuid", "usuario_id": "uuid" }`
- Erros: 400 (nenhum ou os dois parâmetros, ou `usuario_id` que não é UUID), 404 (`chave pix não encontrada` ou `usuário sem conta`)

### POST /interno/movimentacoes
- Só entre serviços (usada por Transferências), sem token
- Corpo: `{ "transferencia_id": "uuid", "conta_origem": "uuid", "conta_destino": "uuid", "valor": 2500 }`
  - `valor`: inteiro maior que zero, no máximo 100000000 (R$ 1.000.000,00)
  - `conta_destino` diferente de `conta_origem`
- Grava o débito na origem e o crédito no destino, os dois com o `transferencia_id`, numa transação só: ou entram os dois, ou nenhum
- Resposta 201: `{ "transferencia_id": "uuid", "saldo_origem": 7500 }` (saldo da origem depois do débito)
- Erros: 400 (dados inválidos), 404 (`conta de origem não encontrada` ou `conta de destino não encontrada`), 422 (`saldo insuficiente`, `conta de origem encerrada` ou `conta de destino encerrada`; nada é gravado). A conferência de conta encerrada vem depois da de repetição: repetir um `transferencia_id` já lançado continua devolvendo o resultado original
- **Concorrência (etapa 3):** a conta de origem fica travada com `SELECT ... FOR NO KEY UPDATE` até o fim da transação, e o saldo só é conferido depois do lock. Dois Pix simultâneos saindo da mesma conta passam um de cada vez, e a conta nunca fica negativa. A trava é só na origem e não usa `FOR UPDATE`, porque esse lock conflita com o da FK de `lancamento` na conta de destino e o Pix cruzado (A→B e B→A ao mesmo tempo) daria deadlock. A versão sem lock está guardada na tag `v0-ingenua`
- **Idempotência (etapa 3):** há uma constraint UNIQUE em `(transferencia_id, tipo)` na tabela `lancamento`. Antes de inserir, a função confere se já existem lançamentos com aquele `transferencia_id`; se já existir, devolve o saldo atual da origem sem lançar de novo. Repetir a chamada com o mesmo `transferencia_id` é seguro e devolve o mesmo formato de resposta

### GET /interno/verificacao
- Só entre serviços (usada pelos testes de carga)
- Resposta 200: `{ "soma_total": 0, "contas_negativas": [{ "id": "uuid", "chave_pix": "string", "saldo": -500 }] }`

## Transferências

Formato de erro igual ao do Auth: `{ "erro": "mensagem" }`, e erros de validação trazem `"detalhes"`.

### GET /transferencias/saude
- Autenticação: não
- Resposta 200: `{ "servico": "transferencias", "banco": true }`

Rotas com autenticação usam `Authorization: Bearer <token>` e respondem 401 (`token ausente`, `token inválido` ou `token expirado`).
Valores sempre em centavos (inteiro).

Transferência, como o cliente vê (ids de conta e de usuário ficam de fora):

```json
{
  "id": "uuid",
  "chave_destino": "joao@pix",
  "valor": 2500,
  "status": "concluida",
  "motivo_falha": null,
  "criada_em": "data ISO",
  "atualizada_em": "data ISO"
}
```

- `status`: `pendente` (começou e não se sabe se terminou: Contas caiu no meio), `concluida` ou `falhou`
- `motivo_falha`: só com `falhou`, ex.: `saldo insuficiente`

### POST /transferencias
- Autenticação: sim
- Cabeçalho obrigatório: `Idempotency-Key: <uuid>`. O cliente gera um UUID por Pix (`crypto.randomUUID()`) e, se precisar repetir **aquele** Pix (erro de rede, timeout, clique duplo), manda a **mesma** chave. A chave é de cada usuário: a mesma chave usada por outra pessoa é outro Pix. Maiúsculas e minúsculas contam como a mesma chave
- Corpo: `{ "chave_destino": "string", "valor": 2500 }`
  - `chave_destino`: 1 a 140 caracteres, normalizada como em Contas (sem espaços nas pontas e em minúsculas)
  - `valor`: inteiro maior que zero, no máximo 100000000 (R$ 1.000.000,00)
- Passo a passo: se a chave já foi usada por este usuário, responde como repetição (abaixo) sem chamar Contas. Senão, acha a conta de quem está logado (`GET /interno/contas?usuario_id=`) e a da chave (`?chave=`), grava a transferência como `pendente`, chama `POST /interno/movimentacoes` de Contas e grava `concluida` ou `falhou`. Quando conclui, grava o evento `transferencia.concluida` na outbox na mesma transação
- Resposta 201: a transferência, com `status: "concluida"`
- Resposta 202: a transferência, com `status: "pendente"`. Acontece quando Contas não respondeu à movimentação (fora do ar ou lento demais nas 3 tentativas): o Pix já está gravado e a rotina de pendentes termina ele (pode ser que Contas até tenha movido o dinheiro e só demorado a responder). Também na repetição de um Pix que ainda está pendente, sem mexer no dinheiro de novo. O cliente pode consultar `GET /transferencias/{id}` depois
- Repetição (mesma chave, mesmo destino, mesmo valor): devolve a resposta do Pix original. Concluído → 201 com a mesma transferência (mesmo `id`); falhou → o mesmo 422 com o mesmo motivo; pendente → 202. Contas não é chamado de novo, então a repetição funciona mesmo com Contas fora do ar. Pedidos simultâneos com a mesma chave movem o dinheiro uma vez só (UNIQUE em `usuario_origem, chave_idempotencia`)
- Erros:
  - 400: dados inválidos, `o cabeçalho Idempotency-Key é obrigatório` ou `o cabeçalho Idempotency-Key deve ser um UUID`
  - 401
  - 404: `chave pix não encontrada`
  - 422: `você ainda não tem conta`, `não dá para mandar Pix para a própria conta` (nada gravado), `saldo insuficiente` (gravada como `falhou`) ou `esta Idempotency-Key já foi usada em outro Pix` (mesma chave com outro destino ou outro valor; nada é feito)
  - 503: `serviço de contas indisponível`. Só quando Contas não responde **antes** da movimentação (ao buscar as contas): nada é gravado e nenhum dinheiro é mexido, então dá para tentar de novo. Se Contas cai **durante** a movimentação, a resposta é 202 (acima)
- Novas tentativas: cada chamada a Contas tem limite de 2 s e até 3 tentativas quando Contas não responde (fora do ar, timeout ou 5xx), com espera de 200 ms e depois 400 ms. Só depois da 3ª falha vem o 503 (antes da movimentação) ou o 202 (na movimentação)
- Rotina de pendentes: a cada minuto, cada réplica de Transferências pega até 50 transferências `pendente` paradas há mais de 1 minuto (`FOR UPDATE SKIP LOCKED`, então duas réplicas nunca pegam a mesma) e chama a movimentação de novo com o mesmo `transferencia_id`. Contas confirmou → `concluida` e o evento vai para a outbox; Contas recusou → `falhou` com o motivo; Contas ainda fora do ar → continua `pendente` e volta 1 minuto depois
- O que Transferências espera de `POST /interno/movimentacoes` ao repetir um `transferencia_id` que já foi lançado: 200 ou 201, sem lançar de novo. Por isso as novas tentativas e a rotina só podem entrar depois que a movimentação de Contas for idempotente

### GET /transferencias/{id}
- Autenticação: sim
- Só quem enviou consulta
- Resposta 200: a transferência
- Erros: 401, 403 (`esta transferência não é sua`), 404 (`transferência não encontrada`, também para id que não é UUID)

### Eventos (outbox)

Quando uma transferência muda para `concluida`, Transferências grava um evento na tabela `outbox` **na mesma transação** que muda o status. Ou entram os dois, ou nenhum. O worker (`transferencias/src/worker`, `npm run worker`) lê a outbox e entrega cada evento em Notificações. Assim o Pix não depende de Notificações estar no ar.

#### Evento `transferencia.concluida`
O worker manda em `POST /interno/eventos` de Notificações:

```json
{
  "id": "uuid do evento (outbox.id)",
  "tipo": "transferencia.concluida",
  "dados": {
    "transferencia_id": "uuid",
    "usuario_origem": "uuid",
    "usuario_destino": "uuid",
    "chave_destino": "string",
    "valor": 2500,
    "concluida_em": "data ISO"
  }
}
```

#### Garantias
- Entrega **pelo menos uma vez**: o mesmo evento pode chegar mais de uma vez (o worker pode entregar e cair antes de marcar como processado).
- Notificações ignora `id` repetido (coluna única) e mesmo assim **responde 2xx**. Se responder erro, o worker entende como falha e tenta de novo, até 10 vezes (ver "Regras do worker").
- Qualquer resposta 2xx conta como entregue. Qualquer outra coisa, ou timeout, conta como falha.
- Não há garantia de ordem entre eventos.

#### Tabela `outbox` (banco de Transferências)
| Coluna | Uso |
| --- | --- |
| `id` | UUID, é o id do evento |
| `tipo` | ex.: `transferencia.concluida` |
| `dados` | JSONB com o conteúdo do evento |
| `status` | `pendente`, `processado` ou `erro` |
| `tentativas` | quantas entregas falharam |
| `disponivel_em` | o worker só pega o evento a partir deste horário |
| `ultimo_erro` | mensagem da última falha |
| `criado_em`, `processado_em` | datas; `processado_em` só existe com status `processado` |

#### Regras do worker
1. Numa transação, pega até 50 eventos com `status = 'pendente' AND disponivel_em <= now()`, ordenados por `disponivel_em`, com `FOR UPDATE SKIP LOCKED`. Várias cópias do worker podem rodar juntas sem pegar o mesmo evento.
2. Entrega cada um em `POST /interno/eventos`.
3. Deu certo: `status = 'processado'`, `processado_em = now()`.
4. Falhou: `tentativas + 1`, `ultimo_erro`, e `disponivel_em = now() + 2^tentativas segundos` (1 s, 2 s, 4 s..., no máximo 60 s). Notificações fora do ar (erro de rede, timeout ou 5xx) nunca tira o evento de `pendente`: ele espera Notificações voltar, sem prazo. Só evento **recusado** (4xx) vira `status = 'erro'`, na 10ª falha.
5. Sem eventos disponíveis, espera um pouco antes da próxima rodada.

Para testar o worker sem o Pix pronto, dá para inserir eventos falsos direto no banco:

```sql
INSERT INTO outbox (tipo, dados)
SELECT 'transferencia.concluida', jsonb_build_object(
  'transferencia_id', gen_random_uuid(),
  'usuario_origem', gen_random_uuid(),
  'usuario_destino', gen_random_uuid(),
  'chave_destino', 'teste@pix',
  'valor', 2500,
  'concluida_em', now())
FROM generate_series(1, 10000);
```

## Notificações

Formato de erro: `{ "erro": "mensagem" }`.
Rotas do usuário exigem `Authorization: Bearer <token>`.
Cada usuário acessa apenas as próprias notificações.

### GET /notificacoes/saude
- Autenticação: não
- Resposta 200: `{ "servico": "notificacoes", "banco": true }`
- Resposta 503: `{ "servico": "notificacoes", "banco": false }`

### GET /notificacoes?pagina=1&limite=20
- Autenticação: sim
- Lista as notificações do usuário logado, da mais nova para a mais antiga
- `pagina`: inteiro a partir de 1, padrão 1
- `limite`: inteiro de 1 a 100, padrão 20
- Resposta 200:
  `{ "notificacoes": [{ "id": "uuid", "mensagem": "string", "lida": false, "criada_em": "data ISO" }], "total": 1, "pagina": 1, "limite": 20, "paginas": 1 }`
- Erros: 400 (paginação inválida), 401 (token ausente, inválido ou expirado)

### PATCH /notificacoes/{id}
- Autenticação: sim
- Corpo: `{ "lida": true }`
- Marca uma notificação do usuário logado como lida
- Repetir a operação mantém a notificação lida e responde 200
- Resposta 200:
  `{ "id": "uuid", "mensagem": "string", "lida": true, "criada_em": "data ISO" }`
- Erros: 400 (corpo inválido), 401, 404 (notificação inexistente ou pertencente a outro usuário)

### DELETE /notificacoes/{id}
- Autenticação: sim, `Authorization: Bearer <token>`
- Corpo: não possui
- Apaga somente o aviso do usuário logado
- Resposta 204: sem corpo
- Erros: 401 (token ausente, inválido ou expirado), 404 (id inválido, aviso inexistente ou pertencente a outro usuário)
- Repetir a exclusão de um aviso já apagado retorna 404
- Excluir um aviso mantém o registro do evento recebido; uma reentrega do mesmo evento não recria o aviso

### POST /interno/eventos
- Somente entre serviços, sem exposição pelo nginx
- Corpo: evento `transferencia.concluida`, conforme o contrato de eventos de Transferências
- Cria um aviso para o usuário de origem e outro para o usuário de destino
- O evento e seus avisos são gravados na mesma transação
- O id do evento é único: recebê-lo novamente não cria avisos duplicados
- Resposta 204, sem corpo, tanto para evento novo quanto para evento já recebido
- Erros: 400 (evento inválido)
