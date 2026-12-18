$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
. (Join-Path $ScriptDir 'statusUi.ps1')

$RepoRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$StatePath = Join-Path $StateDir 'state.json'
$LogPath = Join-Path $StateDir 'uninstall.log'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$NodeModulesPath = Join-Path $RepoRoot 'node_modules'
$DistPath = Join-Path $RepoRoot 'frontend\dist'

$script:UninstallStatus = $null
$script:Failures = @()

function Write-Log {
  param([string]$Message)
  if (-not (Test-Path -LiteralPath $StateDir)) { return }
  try {
    $timestamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    [System.IO.File]::AppendAllText($LogPath, "[$timestamp] $Message`r`n", $Utf8NoBom)
  } catch { }
}

function Read-StatePort {
  if (-not (Test-Path -LiteralPath $StatePath)) { return 0 }
  try {
    $raw = [System.IO.File]::ReadAllText($StatePath).Trim()
    if ([string]::IsNullOrWhiteSpace($raw)) { return 0 }
    $state = $raw | ConvertFrom-Json
    if ($null -eq $state) { return 0 }
    if ([string]$state.port -notmatch '^\d+$') { return 0 }
    return [int][string]$state.port
  } catch {
    return 0
  }
}

function Test-StudyTrackHealth {
  param(
    [int]$Port,
    [int]$TimeoutMs = 3000,
    [int]$Attempts = 3
  )
  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    try {
      $request = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$Port/api/health")
      $request.Method = 'GET'
      $request.Timeout = $TimeoutMs
      $request.ReadWriteTimeout = $TimeoutMs
      $request.Proxy = $null
      $response = $request.GetResponse()
      try {
        if ([int]$response.StatusCode -ne 200) { return $false }
        $stream = $response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        try {
          $body = $reader.ReadToEnd()
        } finally {
          $reader.Dispose()
        }
        $json = $body | ConvertFrom-Json
        if ($json.status -eq 'ok' -and $json.app -eq 'StudyTrack') { return $true }
      } finally {
        $response.Dispose()
      }
    } catch { }
    if ($attempt -lt $Attempts) { Start-Sleep -Milliseconds 500 }
  }
  return $false
}

function Invoke-ChildScript {
  param(
    [string]$ScriptName,
    $Status = $null,
    [int]$MinimumDurationMs = 0
  )

  $powerShellExe = Join-Path $PSHOME 'powershell.exe'
  if (-not (Test-Path -LiteralPath $powerShellExe)) { $powerShellExe = 'powershell.exe' }
  $target = Join-Path $ScriptDir $ScriptName
  if (-not (Test-Path -LiteralPath $target)) {
    throw "No se encontró el script $target."
  }

  $process = $null
  try {
    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = $powerShellExe
    $startInfo.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$target`""
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $process = [System.Diagnostics.Process]::Start($startInfo)
    if ($null -eq $process) {
      throw "No se pudo ejecutar $ScriptName."
    }

    while (-not $process.HasExited) {
      if ($null -ne $Status) {
        try { [System.Windows.Forms.Application]::DoEvents() } catch { }
      }
      Start-Sleep -Milliseconds 100
    }
    $process.WaitForExit()

    if ($null -ne $Status -and $MinimumDurationMs -gt 0) {
      $elapsed = ((Get-Date) - $Status.ShownAt).TotalMilliseconds
      while ($elapsed -lt $MinimumDurationMs) {
        try { [System.Windows.Forms.Application]::DoEvents() } catch { }
        Start-Sleep -Milliseconds 100
        $elapsed = ((Get-Date) - $Status.ShownAt).TotalMilliseconds
      }
    }

    return $process.ExitCode
  } finally {
    if ($null -ne $process) {
      try { $process.Dispose() } catch { }
    }
  }
}

function Remove-TargetPath {
  param(
    [string]$Path,
    [string]$Label
  )
  if (-not (Test-Path -LiteralPath $Path)) {
    Write-Log "No existe ${Label}: $Path; nada que eliminar."
    return
  }
  Set-StatusMessage -Status $script:UninstallStatus -Message "Desinstalando StudyTrack...`r`nEliminando ${Label}."
  Write-Log "Eliminando ${Label}: $Path"
  try {
    Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
  } catch {
    $script:Failures += "$Path ($($_.Exception.Message))"
    Write-Log "ERROR al eliminar ${Label}: $($_.Exception.Message)"
    return
  }
  if (Test-Path -LiteralPath $Path) {
    $script:Failures += "$Path (sigue existiendo)"
    Write-Log "ERROR: $Path sigue existiendo después de eliminarlo."
  }
}

try {
  $port = Read-StatePort
  $isRunning = $false
  if ($port -gt 0) {
    $isRunning = Test-StudyTrackHealth -Port $port
  }

  if (-not (Confirm-Uninstall -StateDir $StateDir)) {
    Write-Log 'Desinstalación cancelada por el usuario.'
    exit 3
  }

  try {
    Set-Location -LiteralPath $RepoRoot
  } catch { }

  if ($isRunning) {
    Write-Log "StudyTrack en marcha en el puerto $port; se detiene antes de eliminar."
    try {
      $script:UninstallStatus = New-StatusForm -Message "Deteniendo StudyTrack...`r`nEspera mientras se cierra el servidor."
    } catch {
      $script:UninstallStatus = $null
      Write-Log "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
    }
    $stopExitCode = Invoke-ChildScript -ScriptName 'stop.ps1' -Status $script:UninstallStatus -MinimumDurationMs 1500
    Close-StatusForm -Status $script:UninstallStatus
    $script:UninstallStatus = $null
    if ($stopExitCode -ne 0) {
      $message = "No se pudo detener StudyTrack (código $stopExitCode); no se ha eliminado ningún archivo.`r`nRevisa los registros en $StateDir."
      Write-Log $message
      Show-ErrorDialog -Message $message
      exit 2
    }
  } else {
    Write-Log 'StudyTrack no está en marcha; se continúa con la desinstalación.'
  }

  try {
    $script:UninstallStatus = New-StatusForm -Message "Desinstalando StudyTrack...`r`nEliminando archivos."
  } catch {
    $script:UninstallStatus = $null
    Write-Log "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
  }

  Remove-TargetPath -Path $NodeModulesPath -Label 'node_modules'
  Remove-TargetPath -Path $DistPath -Label 'frontend\dist'
  Remove-TargetPath -Path $StateDir -Label 'carpeta local de StudyTrack'

  Close-StatusForm -Status $script:UninstallStatus
  $script:UninstallStatus = $null

  if ($script:Failures.Count -gt 0) {
    $remaining = ($script:Failures | ForEach-Object { "- $_" }) -join "`r`n"
    $message = "La desinstalación no se completó. Permanecen estos archivos o carpetas:`r`n$remaining`r`n`r`nCierra los programas que los estén usando y vuelve a ejecutar uninstall.vbs."
    Write-Log $message
    Show-ErrorDialog -Message $message
    exit 2
  }

  Write-Log 'Desinstalación completada.'
  exit 0
} catch {
  Close-StatusForm -Status $script:UninstallStatus
  $script:UninstallStatus = $null
  $message = "No se pudo desinstalar StudyTrack: $($_.Exception.Message)"
  try { Write-Log $message } catch { }
  Show-ErrorDialog -Message $message
  exit 2
} finally {
  Close-StatusForm -Status $script:UninstallStatus
}
