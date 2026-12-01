# roda os testes do notificacoes num banco separado, que é o notificacoes_test
# uso -> na pasta notificacoes  .\test.ps1

$ErrorActionPreference = 'Stop' # qualquer erro ja para o script

$raizProjeto = Split-Path -Parent $PSScriptRoot
$arquivoEnv = Join-Path $raizProjeto '.env'

$linhaSenha = Select-String -LiteralPath $arquivoEnv `
    -Pattern '^NOTIFICACOES_DB_PASSWORD=(.*)$'

# so pode ter uma linha com a senha senao n da pra saber qual usar
if (-not $linhaSenha -or @($linhaSenha).Count -ne 1) {
    throw 'Defina uma única NOTIFICACOES_DB_PASSWORD no .env da raiz.'
}

$senhaBanco = $linhaSenha.Matches[0].Groups[1].Value.Trim()
$senhaBanco = $senhaBanco.Trim('"').Trim("'") # tira as aspas se a senha tiver entre aspas no .env

if ([string]::IsNullOrWhiteSpace($senhaBanco)) {
    throw 'NOTIFICACOES_DB_PASSWORD está vazia.'
}

# codifica a senha senao um @ ou / quebrava a DATABASE_URL
$senhaCodificada = [Uri]::EscapeDataString($senhaBanco)

# guarda os valores antigos pra devolver no final e n bagunçar o terminal
$urlAnterior = $env:DATABASE_URL
$segredoAnterior = $env:JWT_SECRET

# cria o banco notificacoes_test na primeira vez. se ja existir da erro e o *> $null esconde
Push-Location $raizProjeto
docker compose exec -T notificacoes-db createdb -U notificacoes notificacoes_test *> $null
Pop-Location

Push-Location $PSScriptRoot

# o finally roda msm se os testes falharem, daí as variaveis sempre voltam
try {
    $env:DATABASE_URL = "postgres://notificacoes:${senhaCodificada}@localhost:5436/notificacoes_test"
    $env:JWT_SECRET = 'segredo-exclusivo-dos-testes-de-notificacoes'

    npm.cmd test

    if ($LASTEXITCODE -ne 0) {
        throw 'A execução dos testes falhou. Confira o resultado acima.'
    }
}
finally {
    $env:DATABASE_URL = $urlAnterior
    $env:JWT_SECRET = $segredoAnterior
    Pop-Location
}