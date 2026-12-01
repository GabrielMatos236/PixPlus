# pega a soma dos saldos e as contas negativas antes e dps do teste de carga
# se a soma mudar ou tiver conta negativa algum pix criou ou sumiu com dinheiro
# uso -> .\coletar-saldos.ps1 -Etapa antes ou depois
param(
    [ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')]
    [string]$Etapa = 'conferencia'
)

$ErrorActionPreference = 'Stop'

$raizProjeto = Split-Path -Parent $PSScriptRoot
$scriptConsulta = Join-Path $PSScriptRoot 'verificar-saldos.mjs'
$destino = Join-Path $PSScriptRoot "resultados-saldos-$Etapa.json"

Push-Location $raizProjeto

try {
    # manda o verificar-saldos.mjs rodar DENTRO do container do contas pq la ele enxerga o /interno
    $resultado = Get-Content -Raw -Encoding UTF8 $scriptConsulta |
        docker compose exec -T contas node --input-type=module

    if ($LASTEXITCODE -ne 0) {
        throw 'Falha na coleta. Nenhum resultado foi salvo.'
    }

    $json = $resultado -join "`n"
    $null = $json | ConvertFrom-Json # so confere se é json valido antes de salvar

    [System.IO.File]::WriteAllText(
        $destino,
        $json + "`n",
        [System.Text.UTF8Encoding]::new($false)
    )

    Write-Host "Coleta salva em: $destino"
}
finally {
    Pop-Location
}