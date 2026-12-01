# roda o transferencias no seu pc, ligado no banco transferencias do docker (porta 5435)
# uso, na pasta transferencias  .\dev.ps1
# o servico reinicia sozinho qnd vc salva um arquivo. ctrl+c pra parar

# pega a senha do banco no .env da raiz, assim nenhuma senha fica escrita no script
$arquivoEnv = Join-Path $PSScriptRoot '..\.env'
$linha = Select-String -Path $arquivoEnv -Pattern '^TRANSFERENCIAS_DB_PASSWORD=(.*)$'
if (-not $linha) {
    Write-Host 'TRANSFERENCIAS_DB_PASSWORD não encontrada no .env da raiz do projeto.' -ForegroundColor Red
    exit 1
}
$senha = $linha.Matches[0].Groups[1].Value.Trim()
$env:DATABASE_URL = "postgres://transferencias:$senha@localhost:5435/transferencias"
# o msm JWT_SECRET dos outros servicos, senao um n aceita o token do outro
$linhaSegredo = Select-String -Path $arquivoEnv -Pattern '^JWT_SECRET=(.*)$'
$env:JWT_SECRET = $linhaSegredo.Matches[0].Groups[1].Value.Trim()

Set-Location $PSScriptRoot

# aplica as migrations antes de subir, se der erro nem sobe
npm run migrate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npm run dev
