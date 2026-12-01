# roda os testes automatizados do contas num banco separado, que é o contas_test,
# dentro do msm container contas-db. o banco de desenvolvimento n é mexido
# uso -> na pasta contas  .\test.ps1

$raiz = Join-Path $PSScriptRoot '..'
$linha = Select-String -Path (Join-Path $raiz '.env') -Pattern '^CONTAS_DB_PASSWORD=(.*)$'
if (-not $linha) {
    Write-Host 'CONTAS_DB_PASSWORD não encontrada no .env da raiz do projeto.' -ForegroundColor Red
    exit 1
}
$senha = $linha.Matches[0].Groups[1].Value.Trim()

# cria o banco contas_test na primeira vez. se ja existir da erro e o *> $null esconde
Push-Location $raiz
docker compose exec -T contas-db createdb -U contas contas_test *> $null
Pop-Location

$env:DATABASE_URL = "postgres://contas:$senha@localhost:5434/contas_test"
# segredo fake so pros testes, n precisa ser o de vdd
$env:JWT_SECRET = 'segredo-so-para-os-testes-automatizados'
Set-Location $PSScriptRoot
npm test
exit $LASTEXITCODE
