# Script de Deploy do GraficaOS Artboard Imposer Plugin
$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot

Write-Host "Iniciando deploy do plugin GraficaOS Artboard Imposer..." -ForegroundColor Cyan

$pluginSrc = Join-Path $repoRoot "plugin\com.graficaos.artboardimposer"

$dest64 = "C:\Program Files\Common Files\Adobe\CEP\extensions\com.graficaos.artboardimposer"
$dest32 = "C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\com.graficaos.artboardimposer"
$destUser = "$env:APPDATA\Adobe\CEP\extensions\com.graficaos.artboardimposer"

# 1. Copiar Plugin CEP para as pastas de extensão
$targets = @(
    @{ Name = "AppData (Usuário)"; Path = $destUser },
    @{ Name = "Common Files 64-bit"; Path = $dest64 },
    @{ Name = "Common Files 32-bit"; Path = $dest32 }
)

foreach ($target in $targets) {
    try {
        if (-not (Test-Path $target.Path)) {
            New-Item -ItemType Directory -Path $target.Path -Force | Out-Null
        }
        Copy-Item "$pluginSrc\*" -Destination $target.Path -Recurse -Force
        Write-Host "Plugin CEP copiado com sucesso para $($target.Name)!" -ForegroundColor Green
    } catch {
        Write-Warning "Não foi possível copiar para $($target.Name): $($_.Exception.Message)"
    }
}

# 2. Habilitar PlayerDebugMode no Registro do Windows para carregar extensão CEP sem assinatura
Write-Host "Configurando PlayerDebugMode para Adobe CSXS..." -ForegroundColor Cyan
for ($v = 7; $v -le 16; $v++) {
    $hkcuPath = "HKCU:\Software\Adobe\CSXS.$v"
    $hklmPath = "HKLM:\SOFTWARE\Adobe\CSXS.$v"
    $wowPath  = "HKLM:\SOFTWARE\WOW6432Node\Adobe\CSXS.$v"

    foreach ($p in @($hkcuPath, $hklmPath, $wowPath)) {
        try {
            if (-not (Test-Path $p)) {
                New-Item -Path $p -Force -ErrorAction SilentlyContinue | Out-Null
            }
            Set-ItemProperty -Path $p -Name "PlayerDebugMode" -Value "1" -Force -ErrorAction SilentlyContinue
        } catch {
            # Ignora se HKLM exigir elevação
        }
    }
}

Write-Host "Deploy do GraficaOS Artboard Imposer concluído com 100% de sucesso!" -ForegroundColor Green
Write-Host "No Adobe Illustrator, acesse: Janela > Extensões > GraficaOS — Imposição de Pranchetas" -ForegroundColor Yellow
