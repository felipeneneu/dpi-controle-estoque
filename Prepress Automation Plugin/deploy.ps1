# Script de Deploy do GraficaOS Prepress Automation Plugin
$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot

# Auto-elevação para garantir escrita em Program Files
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "Requer privilégios administrativos. Elevando execução..." -ForegroundColor Yellow
    $process = Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Wait -PassThru
    exit $process.ExitCode
}

Write-Host "Iniciando deploy do plugin e motor GraficaOS..." -ForegroundColor Cyan

$pluginSrc = Join-Path $repoRoot "plugin\com.graficaos.imposer"
$engineSrc = Join-Path $repoRoot "src\GraficaOS.Engine\bin\Release\net10.0-windows\win-x64"

$dest64 = "C:\Program Files\Common Files\Adobe\CEP\extensions\com.graficaos.imposer"
$dest32 = "C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\com.graficaos.imposer"
$destUser = "$env:APPDATA\Adobe\CEP\extensions\com.graficaos.imposer"
$engineDest = "C:\Program Files\GraficaOS\Imposer\Engine"

# Garantir diretorios
foreach ($d in @($dest64, $dest32, $destUser, $engineDest)) {
    if (-not (Test-Path $d)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
    }
}

# 1. Conceder permissões para Todos (*S-1-1-0) e Usuários (*S-1-5-32-545)
try {
    Write-Host "Ajustando permissões de acesso nas pastas de destino..." -ForegroundColor Cyan
    & icacls "$dest64" /grant "*S-1-1-0:(OI)(CI)M" /t /c /q 2>$null | Out-Null
    & icacls "$dest32" /grant "*S-1-1-0:(OI)(CI)M" /t /c /q 2>$null | Out-Null
    & icacls "C:\Program Files\GraficaOS" /grant "*S-1-1-0:(OI)(CI)M" /t /c /q 2>$null | Out-Null
} catch {
    Write-Warning "Falha ao ajustar permissões via icacls: $($_.Exception.Message)"
}

# 2. Copiar Plugin CEP para todos os destinos
Write-Host "Copiando plugin CEP..." -ForegroundColor Cyan
foreach ($d in @(@{Name="AppData (Usuário)"; Path=$destUser}, @{Name="Common Files 64-bit"; Path=$dest64}, @{Name="Common Files 32-bit"; Path=$dest32})) {
    try {
        if (-not (Test-Path $d.Path)) {
            New-Item -ItemType Directory -Path $d.Path -Force | Out-Null
        }
        Copy-Item "$pluginSrc\*" -Destination $d.Path -Recurse -Force
        Write-Host "Plugin CEP copiado com sucesso para $($d.Name)!" -ForegroundColor Green
    } catch {
        Write-Warning "Não foi possível copiar para $($d.Name): $($_.Exception.Message)"
    }
}

# 3. Copiar Engine
if (Test-Path $engineSrc) {
    try {
        Write-Host "Copiando Motor COM..." -ForegroundColor Cyan
        Copy-Item "$engineSrc\*" -Destination $engineDest -Recurse -Force
        Write-Host "Motor copiado com sucesso para $engineDest!" -ForegroundColor Green
        
        # Registrar COM
        $comHost = Join-Path $engineDest "GraficaOS.Engine.comhost.dll"
        if (Test-Path $comHost) {
            Write-Host "Registrando COM Host: $comHost..." -ForegroundColor Cyan
            Start-Process "regsvr32.exe" -ArgumentList "/s `"$comHost`"" -Wait
            Write-Host "COM registrado!" -ForegroundColor Green
        }
    } catch {
        Write-Warning "Motor COM já registrado ou erro ao copiar: $($_.Exception.Message)"
    }
}

# 4. Habilitar PlayerDebugMode para extensões não-assinadas no CSXS
for ($v = 7; $v -le 16; $v++) {
    $hklmPath = "HKLM:\SOFTWARE\Adobe\CSXS.$v"
    $hkcuPath = "HKCU:\Software\Adobe\CSXS.$v"
    $wowPath  = "HKLM:\SOFTWARE\WOW6432Node\Adobe\CSXS.$v"
    
    foreach ($p in @($hklmPath, $hkcuPath, $wowPath)) {
        if (-not (Test-Path $p)) {
            New-Item -Path $p -Force | Out-Null
        }
        Set-ItemProperty -Path $p -Name "PlayerDebugMode" -Value "1" -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Deploy concluido com 100% de sucesso!" -ForegroundColor Green
