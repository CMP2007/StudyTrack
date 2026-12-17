$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
$RepoRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$LogPath = Join-Path $StateDir 'install.log'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Initialize-StateDir {
  if (-not (Test-Path -LiteralPath $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
  }
}

function Reset-LogFile {
  param([string]$Path)
  try {
    if (Test-Path -LiteralPath $Path) {
      $existing = Get-Item -LiteralPath $Path -ErrorAction SilentlyContinue
      if ($null -ne $existing -and $existing.Length -gt 0) {
        $previousPath = [System.IO.Path]::ChangeExtension($Path, '.prev.log')
        Copy-Item -LiteralPath $Path -Destination $previousPath -Force -ErrorAction Stop
      }
    }
  } catch { }
  [System.IO.File]::WriteAllText($Path, '', $Utf8NoBom)
}

function Write-Log {
  param([string]$Message)
  $timestamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  [System.IO.File]::AppendAllText($LogPath, "[$timestamp] $Message`r`n", $Utf8NoBom)
}

function Fail {
  param([string]$Message)
  Write-Log "ERROR: $Message"
  exit 1
}

try {
  Initialize-StateDir
  Reset-LogFile -Path $LogPath
} catch {
  exit 1
}

$nodeCommand = $null
$npmCommand = $null
$nodePath = ''
$npmPath = ''
$nodeVersionText = ''

try {
  Write-Log 'Instalación local de StudyTrack solicitada.'

  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $nodeCommand) {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  }
  if (-not $nodeCommand) {
    Fail 'Node.js no está disponible en el PATH. Instala Node 22.12.0 o superior.'
  }

  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npmCommand) {
    $npmCommand = Get-Command npm -ErrorAction SilentlyContinue
  }
  if (-not $npmCommand) {
    Fail 'npm no está disponible en el PATH. Instala Node 22.12.0 o superior.'
  }

  $nodePath = $nodeCommand.Path
  if ([string]::IsNullOrWhiteSpace($nodePath)) { $nodePath = $nodeCommand.Source }
  if ([string]::IsNullOrWhiteSpace($nodePath)) { $nodePath = $nodeCommand.Definition }

  $npmPath = $npmCommand.Path
  if ([string]::IsNullOrWhiteSpace($npmPath)) { $npmPath = $npmCommand.Source }
  if ([string]::IsNullOrWhiteSpace($npmPath)) { $npmPath = $npmCommand.Definition }

  try {
    $nodeVersionText = (& $nodePath -v 2>&1 | Out-String).Trim()
  } catch {
    Fail "No se pudo ejecutar Node: $($_.Exception.Message)"
  }
  Write-Log "Node: $nodeVersionText ($nodePath)"
  Write-Log "npm: $npmPath"

  if ($nodeVersionText -match '^v?(\d+\.\d+\.\d+)$') {
    $nodeVersion = [version]$Matches[1]
  } else {
    Fail "No se pudo interpretar la versión de Node: $nodeVersionText"
  }
  if ($nodeVersion -lt [version]'22.12.0') {
    Fail "Node $nodeVersionText no es compatible; se requiere Node 22.12.0 o superior."
  }

  $packagePath = Join-Path $RepoRoot 'package.json'
  if (-not (Test-Path -LiteralPath $packagePath)) {
    Fail "No se encontró package.json en $RepoRoot."
  }

  try {
    Set-Location -LiteralPath $RepoRoot
  } catch {
    Fail "No se pudo acceder al repositorio en ${RepoRoot}: $($_.Exception.Message)"
  }
  Write-Log "Directorio de trabajo: $RepoRoot"

  Write-Log 'Ejecutando npm ci...'
  $previousErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $npmPath ci 2>&1 | ForEach-Object { Write-Log ([string]$_) }
  $npmExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousErrorActionPreference
  if ($npmExitCode -ne 0) {
    Fail "npm ci falló con código $npmExitCode."
  }

  Write-Log 'Ejecutando npm run build...'
  $previousErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $npmPath run build 2>&1 | ForEach-Object { Write-Log ([string]$_) }
  $buildExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousErrorActionPreference
  if ($buildExitCode -ne 0) {
    Fail "npm run build falló con código $buildExitCode."
  }

  $indexPath = Join-Path $RepoRoot 'frontend\dist\index.html'
  if (-not (Test-Path -LiteralPath $indexPath)) {
    Fail "El build terminó pero falta $indexPath."
  }

  Write-Log 'Instalación completada: dependencias instaladas y frontend construido.'
  exit 0
} catch {
  try { Write-Log "ERROR inesperado: $($_.Exception.Message)" } catch { }
  exit 1
}
