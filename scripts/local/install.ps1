$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
. (Join-Path $ScriptDir 'statusUi.ps1')

$RepoRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$LogPath = Join-Path $StateDir 'install.log'
$DesktopDir = [Environment]::GetFolderPath('Desktop')
$IconPath = Join-Path $RepoRoot 'frontend\public\favicon.ico'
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

function Set-StudyTrackShortcuts {
  if ([string]::IsNullOrWhiteSpace($DesktopDir) -or -not (Test-Path -LiteralPath $DesktopDir)) {
    throw 'No se encontró la carpeta del Escritorio.'
  }
  if (-not (Test-Path -LiteralPath $IconPath)) {
    throw "No se encontró el icono $IconPath."
  }
  $wscriptPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
  if (-not (Test-Path -LiteralPath $wscriptPath)) {
    throw "No se encontró wscript.exe en $wscriptPath."
  }

  $shortcuts = @(
    [pscustomobject]@{
      Path = Join-Path $DesktopDir 'StudyTrack.lnk'
      Script = Join-Path $ScriptDir 'studytrack.vbs'
      Description = 'Iniciar o detener StudyTrack'
    },
    [pscustomobject]@{
      Path = Join-Path $RepoRoot 'Instalar StudyTrack.lnk'
      Script = Join-Path $ScriptDir 'install.vbs'
      Description = 'Instalar StudyTrack'
    },
    [pscustomobject]@{
      Path = Join-Path $RepoRoot 'Desinstalar StudyTrack.lnk'
      Script = Join-Path $ScriptDir 'uninstall.vbs'
      Description = 'Desinstalar StudyTrack'
    }
  )

  $shell = New-Object -ComObject WScript.Shell
  foreach ($item in $shortcuts) {
    if (-not (Test-Path -LiteralPath $item.Script)) {
      throw "No se encontró el script $($item.Script)."
    }
    $shortcut = $shell.CreateShortcut($item.Path)
    $shortcut.TargetPath = $wscriptPath
    $shortcut.Arguments = "`"$($item.Script)`""
    $shortcut.WorkingDirectory = $ScriptDir
    $shortcut.Description = $item.Description
    $shortcut.IconLocation = "$IconPath,0"
    $shortcut.Save()
    Write-Log "Acceso directo creado o actualizado: $($item.Path)"
  }
}

$script:InstallStatus = $null

function Fail {
  param([string]$Message)
  Write-Log "ERROR: $Message"
  Close-StatusForm -Status $script:InstallStatus
  $script:InstallStatus = $null
  exit 1
}

function Add-LogFile {
  param([string]$Path)
  try {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    $text = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    foreach ($line in ($text -split "`r?`n")) {
      if (-not [string]::IsNullOrWhiteSpace($line)) {
        Write-Log $line
      }
    }
  } catch { }
}

function Invoke-NpmStep {
  param(
    [string]$Arguments,
    [string]$StatusMessage,
    [string]$OutputLogPath,
    [string]$ErrorLogPath
  )

  Set-StatusMessage -Status $script:InstallStatus -Message $StatusMessage
  foreach ($path in @($OutputLogPath, $ErrorLogPath)) {
    if (Test-Path -LiteralPath $path) {
      Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    }
  }

  $cmdLine = "/d /c `"`"$npmPath`" $Arguments > `"$OutputLogPath`" 2> `"$ErrorLogPath`"`""
  $process = Start-Process -FilePath $env:ComSpec `
    -ArgumentList $cmdLine `
    -WorkingDirectory $RepoRoot `
    -WindowStyle Hidden `
    -PassThru
  if ($null -eq $process) {
    throw "No se pudo ejecutar npm $Arguments."
  }

  while (-not $process.HasExited) {
    if ($null -ne $script:InstallStatus) {
      try { [System.Windows.Forms.Application]::DoEvents() } catch { }
    }
    Start-Sleep -Milliseconds 100
  }
  $process.WaitForExit()
  $exitCode = $process.ExitCode
  $process.Dispose()

  Add-LogFile -Path $OutputLogPath
  Add-LogFile -Path $ErrorLogPath
  return $exitCode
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

  try {
    $script:InstallStatus = New-StatusForm -Message "Instalando StudyTrack...`r`nInstalando dependencias (npm ci --include=dev). Esto puede tardar varios minutos."
  } catch {
    $script:InstallStatus = $null
    Write-Log "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
  }

  Write-Log 'Ejecutando npm ci --include=dev...'
  $npmExitCode = Invoke-NpmStep `
    -Arguments 'ci --include=dev' `
    -StatusMessage "Instalando StudyTrack...`r`nInstalando dependencias (npm ci --include=dev). Esto puede tardar varios minutos." `
    -OutputLogPath (Join-Path $StateDir 'install.npm.stdout.log') `
    -ErrorLogPath (Join-Path $StateDir 'install.npm.stderr.log')
  if ($npmExitCode -ne 0) {
    Fail "npm ci --include=dev falló con código $npmExitCode."
  }

  Write-Log 'Ejecutando npm run build...'
  $buildExitCode = Invoke-NpmStep `
    -Arguments 'run build' `
    -StatusMessage "Instalando StudyTrack...`r`nConstruyendo la interfaz (npm run build)." `
    -OutputLogPath (Join-Path $StateDir 'install.build.stdout.log') `
    -ErrorLogPath (Join-Path $StateDir 'install.build.stderr.log')
  if ($buildExitCode -ne 0) {
    Fail "npm run build falló con código $buildExitCode."
  }

  Write-Log 'Ejecutando npm prune --omit=dev...'
  $pruneExitCode = Invoke-NpmStep `
    -Arguments 'prune --omit=dev' `
    -StatusMessage "Instalando StudyTrack...`r`nRetirando dependencias de desarrollo (npm prune --omit=dev)." `
    -OutputLogPath (Join-Path $StateDir 'install.prune.stdout.log') `
    -ErrorLogPath (Join-Path $StateDir 'install.prune.stderr.log')
  if ($pruneExitCode -ne 0) {
    Fail "npm prune --omit=dev falló con código $pruneExitCode."
  }

  $indexPath = Join-Path $RepoRoot 'frontend\dist\index.html'
  if (-not (Test-Path -LiteralPath $indexPath)) {
    Fail "La instalación terminó pero falta $indexPath."
  }

  Set-StatusMessage -Status $script:InstallStatus -Message "Instalando StudyTrack...`r`nCreando accesos directos con el icono."
  try {
    Set-StudyTrackShortcuts
  } catch {
    Fail "No se pudieron crear los accesos directos: $($_.Exception.Message)"
  }

  Close-StatusForm -Status $script:InstallStatus
  $script:InstallStatus = $null
  Write-Log 'Instalación completada: dependencias de producción instaladas y frontend construido.'
  exit 0
} catch {
  try { Write-Log "ERROR inesperado: $($_.Exception.Message)" } catch { }
  Close-StatusForm -Status $script:InstallStatus
  $script:InstallStatus = $null
  exit 1
}
