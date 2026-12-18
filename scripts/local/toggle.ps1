param([switch]$StopOnly)

$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
. (Join-Path $ScriptDir 'statusUi.ps1')

$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$StatePath = Join-Path $StateDir 'state.json'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$MutexName = 'StudyTrack.Launcher.SingleInstance'

function Initialize-StateDir {
  if (-not (Test-Path -LiteralPath $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
  }
}

function Write-ToggleLog {
  param([string]$Message)
  try {
    Initialize-StateDir
    $logPath = Join-Path $StateDir 'studytrack.log'
    $timestamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    [System.IO.File]::AppendAllText($logPath, "[$timestamp] $Message`r`n", $Utf8NoBom)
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

function Test-PortFree {
  param([int]$Port)
  $listener = $null
  try {
    $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
    $listener.Start()
    return $true
  } catch {
    return $false
  } finally {
    if ($null -ne $listener) {
      try { $listener.Stop() } catch { }
    }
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

function Invoke-LauncherScript {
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

$mutex = $null
$hasHandle = $false
$exitCode = 0
$status = $null

try {
  try {
    $mutex = New-Object System.Threading.Mutex($false, $MutexName)
    try {
      $hasHandle = $mutex.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
      $hasHandle = $true
    }
  } catch {
    $mutex = $null
    $hasHandle = $false
    Write-ToggleLog "No se pudo crear el bloqueo de instancia: $($_.Exception.Message). Se continúa sin bloqueo."
  }

  if ($null -ne $mutex -and -not $hasHandle) {
    Write-ToggleLog 'Operación ignorada: ya hay un inicio o una parada en curso.'
    Show-TransientInfo -Message "StudyTrack se está iniciando o deteniendo.`r`nEspera a que termine y vuelve a intentarlo."
    $exitCode = 0
  } else {
    $port = Read-StatePort
    $showInitialStatus = -not ($StopOnly -and $port -eq 0)

    if ($showInitialStatus) {
      if ($StopOnly -or $port -gt 0) {
        $initialMessage = "Comprobando StudyTrack...`r`nEspera un momento."
      } else {
        $initialMessage = "Iniciando StudyTrack...`r`nEspera mientras se prepara la aplicación."
      }
      try {
        $status = New-StatusForm -Message $initialMessage
      } catch {
        $status = $null
        Write-ToggleLog "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
      }
    }

    $isRunning = $false
    if ($port -gt 0 -and -not (Test-PortFree -Port $port)) {
      $isRunning = Test-StudyTrackHealth -Port $port
    }

    if ($isRunning) {
      Close-StatusForm -Status $status
      $status = $null
      if (Confirm-Stop -Port $port) {
        try {
          $status = New-StatusForm -Message "Deteniendo StudyTrack...`r`nEspera mientras se cierra el servidor."
        } catch {
          $status = $null
          Write-ToggleLog "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
        }
        $exitCode = Invoke-LauncherScript -ScriptName 'stop.ps1' -Status $status -MinimumDurationMs 1500
      } else {
        Write-ToggleLog 'Detención cancelada por el usuario.'
        $exitCode = 0
      }
    } elseif ($StopOnly) {
      Close-StatusForm -Status $status
      $status = $null
      $exitCode = Invoke-LauncherScript -ScriptName 'stop.ps1'
    } else {
      Set-StatusMessage -Status $status -Message "Iniciando StudyTrack...`r`nEspera mientras se prepara la aplicación."
      $exitCode = Invoke-LauncherScript -ScriptName 'start.ps1' -Status $status -MinimumDurationMs 2000
    }
  }
} catch {
  Write-ToggleLog "ERROR en toggle.ps1: $($_.Exception.Message)"
  $exitCode = 1
} finally {
  Close-StatusForm -Status $status
  if ($hasHandle -and $null -ne $mutex) {
    try { $mutex.ReleaseMutex() } catch { }
  }
  if ($null -ne $mutex) {
    try { $mutex.Dispose() } catch { }
  }
}

exit $exitCode
