$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$StatePath = Join-Path $StateDir 'state.json'
$LogPath = Join-Path $StateDir 'studytrack.log'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Initialize-StateDir {
  if (-not (Test-Path -LiteralPath $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
  }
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

function Clear-State {
  if (Test-Path -LiteralPath $StatePath) {
    Remove-Item -LiteralPath $StatePath -Force -ErrorAction SilentlyContinue
    Write-Log 'Estado guardado eliminado.'
  }
}

function Read-State {
  if (-not (Test-Path -LiteralPath $StatePath)) { return $null }
  try {
    $raw = [System.IO.File]::ReadAllText($StatePath).Trim()
    if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
    $state = $raw | ConvertFrom-Json
    if ($null -eq $state) { return $null }
    if ([string]::IsNullOrWhiteSpace([string]$state.pid)) { return $null }
    if ([string]::IsNullOrWhiteSpace([string]$state.port)) { return $null }
    if ([string]::IsNullOrWhiteSpace([string]$state.startedAt)) { return $null }
    if ([string]$state.pid -notmatch '^\d+$') { return $null }
    if ([string]$state.port -notmatch '^\d+$') { return $null }
    $parsedDate = [DateTime]::Parse([string]$state.startedAt)
    return [pscustomobject]@{
      pid = [int][string]$state.pid
      port = [int][string]$state.port
      startedAt = [string]$state.startedAt
    }
  } catch {
    return $null
  }
}

function Get-ProcessCommandLine {
  param([int]$TargetPid)
  try {
    $cim = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $TargetPid" -ErrorAction Stop
    if ($null -ne $cim) { return [string]$cim.CommandLine }
  } catch { }
  return ''
}

function Test-PortOwnedByProcess {
  param(
    [int]$Port,
    [int]$TargetPid
  )
  try {
    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
    foreach ($connection in @($connections)) {
      if ([int]$connection.OwningProcess -eq $TargetPid) { return $true }
    }
  } catch { }
  return $false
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

function Test-PortFree {
  param([int]$Port)
  try {
    $properties = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
    foreach ($endpoint in $properties.GetActiveTcpListeners()) {
      if ($endpoint.Port -eq $Port) { return $false }
    }
  } catch { }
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

try {
  Initialize-StateDir
} catch {
  exit 1
}

try {
  Write-Log 'Detención local de StudyTrack solicitada.'

  if (-not (Test-Path -LiteralPath $StatePath)) {
    Write-Log 'La aplicación no está en marcha (no hay estado guardado).'
    exit 0
  }

  $state = Read-State
  if ($null -eq $state) {
    Clear-State
    Fail 'El estado guardado está corrupto o incompleto; no se detiene ningún proceso y se limpia el estado.'
  }

  Write-Log "Estado guardado: PID $($state.pid), puerto $($state.port), inicio $($state.startedAt)."

  $process = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
  if ($null -eq $process) {
    Clear-State
    Fail "El proceso $($state.pid) ya no existe; estado caducado. No se detiene ningún proceso."
  }

  if ($process.ProcessName -ine 'node') {
    Clear-State
    Fail "El PID $($state.pid) corresponde a '$($process.ProcessName)', no a node.exe; no se detiene y se limpia el estado caducado."
  }

  $commandLine = Get-ProcessCommandLine -TargetPid $state.pid
  if ([string]::IsNullOrWhiteSpace($commandLine) -or $commandLine -notmatch 'backend[\\/]src[\\/]server\.js') {
    Clear-State
    Fail "El PID $($state.pid) no ejecuta backend\src\server.js; no se detiene y se limpia el estado caducado."
  }

  $storedStart = $null
  try {
    $storedStart = [DateTime]::Parse($state.startedAt).ToUniversalTime()
  } catch {
    $storedStart = $null
  }
  if ($null -eq $storedStart) {
    Clear-State
    Fail 'La hora de inicio guardada no es válida; no se detiene ningún proceso y se limpia el estado.'
  }

  $actualStart = $process.StartTime.ToUniversalTime()
  if ([Math]::Abs(($actualStart - $storedStart).TotalSeconds) -gt 5) {
    Clear-State
    Fail "El PID $($state.pid) pertenece a otro proceso (hora de inicio distinta); no se detiene y se limpia el estado caducado."
  }

  if (-not (Test-PortOwnedByProcess -Port $state.port -TargetPid $state.pid)) {
    Clear-State
    Fail "El puerto $($state.port) no pertenece al PID $($state.pid); no se detiene y se limpia el estado caducado."
  }

  if (-not (Test-StudyTrackHealth -Port $state.port)) {
    Clear-State
    Fail "El servicio del puerto $($state.port) no responde como StudyTrack; no se detiene el proceso y se limpia el estado caducado."
  }

  Write-Log "Verificación correcta: PID $($state.pid) es node.exe con backend\src\server.js, misma hora de inicio, puerto $($state.port) propio y salud de StudyTrack."

  try {
    Stop-Process -Id $state.pid -Force -ErrorAction Stop
  } catch {
    Fail "No se pudo detener el proceso $($state.pid): $($_.Exception.Message)"
  }

  $deadline = (Get-Date).AddSeconds(15)
  $stopped = $false
  while ((Get-Date) -lt $deadline) {
    $remaining = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
    if ($null -eq $remaining -and (Test-PortFree -Port $state.port)) {
      $stopped = $true
      break
    }
    Start-Sleep -Milliseconds 250
  }

  if (-not $stopped) {
    Fail "El proceso $($state.pid) no terminó o el puerto $($state.port) sigue ocupado; no se limpia el estado."
  }

  Clear-State
  Write-Log "Aplicación detenida: PID $($state.pid) terminado y puerto $($state.port) liberado."
  exit 0
} catch {
  try { Write-Log "ERROR inesperado: $($_.Exception.Message)" } catch { }
  exit 1
}
