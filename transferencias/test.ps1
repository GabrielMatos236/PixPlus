# roda os testes automatizados do transferencias num banco separado, que é o transferencias_test,
# dentro do msm container transferencias-db. o banco de desenvolvimento n é mexido
# uso -> na pasta transferencias  .\test.ps1

$raiz = Join-Path $PSScriptRoot '..'
$linha = Select-String -Path (Join-Path $raiz '.env') -Pattern '^TRANSFERENCIAS_DB_PASSWORD=(.*)$'
if (-not $linha) {
    Write-Host 'TRANSFERENCIAS_DB_PASSWORD não encontrada no .env da raiz do projeto.' -ForegroundColor Red
    exit 1
}
$senha = $linha.Matches[0].Groups[1].Value.Trim()

# cria o banco transferencias_test na primeira vez. se ja existir da erro e o *> $null esconde
Push-Location $raiz
docker compose exec -T transferencias-db createdb -U transferencias transferencias_test *> $null
Pop-Location

$env:DATABASE_URL = "postgres://transferencias:$senha@localhost:5435/transferencias_test"
# segredo fake so pros testes, n precisa ser o de vdd
$env:JWT_SECRET = 'segredo-so-para-os-testes-automatizados'
Set-Location $PSScriptRoot
npm test
exit $LASTEXITCODE
