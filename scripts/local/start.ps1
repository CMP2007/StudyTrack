$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
$RepoRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$LocalAppData = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($LocalAppData)) {
  $LocalAppData = [Environment]::GetFolderPath('LocalApplicationData')
}
$StateDir = Join-Path $LocalAppData 'StudyTrack'
$StatePath = Join-Path $StateDir 'state.json'
$LogPath = Join-Path $StateDir 'studytrack.log'
$DataDir = Join-Path $StateDir 'data'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$Ports = @(27431, 27432, 27433, 27434, 27435)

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

function Fail {
  param([string]$Message)
  Write-Log "ERROR: $Message"
  exit 1
}

function Read-SharedText {
  param([string]$Path)
  if (-not (Test-Path -LiteralPath $Path)) { return '' }
  try {
    $stream = [System.IO.File]::Open(
      $Path,
      [System.IO.FileMode]::Open,
      [System.IO.FileAccess]::Read,
      [System.IO.FileShare]::ReadWrite
    )
    try {
      $reader = New-Object System.IO.StreamReader($stream)
      try {
        return $reader.ReadToEnd()
      } finally {
        $reader.Dispose()
      }
    } finally {
      $stream.Dispose()
    }
  } catch {
    return ''
  }
}

function Get-StudyTrackHealth {
  param(
    [int]$Port,
    [int]$TimeoutMs = 3000,
    [int]$Attempts = 1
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

function Get-ListeningProcessId {
  param([int]$Port)
  try {
    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
    foreach ($connection in @($connections)) {
      if ([int]$connection.OwningProcess -gt 0) { return [int]$connection.OwningProcess }
    }
  } catch { }
  return 0
}

function Get-ProcessCommandLine {
  param([int]$TargetPid)
  try {
    $cim = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $TargetPid" -ErrorAction Stop
    if ($null -ne $cim) { return [string]$cim.CommandLine }
  } catch { }
  return ''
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

function Save-State {
  param(
    [int]$TargetPid,
    [int]$Port,
    [DateTime]$StartedAt
  )
  $state = [ordered]@{
    pid = $TargetPid
    port = $Port
    startedAt = $StartedAt.ToUniversalTime().ToString('o')
  }
  $json = $state | ConvertTo-Json
  [System.IO.File]::WriteAllText($StatePath, $json, $Utf8NoBom)
}

function Open-ExistingStudyTrack {
  param([int]$Port)
  Write-Log "StudyTrack ya está en marcha en http://127.0.0.1:$Port; no se inicia otro servidor."
  $listenerPid = Get-ListeningProcessId -Port $Port
  if ($listenerPid -gt 0) {
    try {
      $listenerProcess = Get-Process -Id $listenerPid -ErrorAction Stop
      $listenerCommand = Get-ProcessCommandLine -TargetPid $listenerPid
      if ($listenerProcess.ProcessName -ieq 'node' -and $listenerCommand -match 'backend[\\/]src[\\/]server\.js') {
        Save-State -TargetPid $listenerPid -Port $Port -StartedAt $listenerProcess.StartTime
        Write-Log "Estado actualizado: PID $listenerPid, puerto $Port."
      } else {
        Write-Log 'El proceso que escucha no parece ser el servidor de StudyTrack; no se actualiza el estado.'
      }
    } catch {
      Write-Log "No se pudo inspeccionar el proceso del puerto ${Port}: $($_.Exception.Message)"
    }
  }
  Write-Log "Abriendo el navegador en http://127.0.0.1:$Port."
  Start-Process -FilePath "http://127.0.0.1:$Port"
  exit 0
}

try {
  Initialize-StateDir
  Reset-LogFile -Path $LogPath
} catch {
  exit 1
}

try {
  Write-Log 'Inicio local de StudyTrack solicitado.'

  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $nodeCommand) {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  }
  if (-not $nodeCommand) {
    Fail 'Node.js no está disponible en el PATH. Instala Node 22.12.0 o superior.'
  }

  $nodePath = $nodeCommand.Path
  if ([string]::IsNullOrWhiteSpace($nodePath)) { $nodePath = $nodeCommand.Source }
  if ([string]::IsNullOrWhiteSpace($nodePath)) { $nodePath = $nodeCommand.Definition }

  $nodeVersionText = ''
  try {
    $nodeVersionText = (& $nodePath -v 2>&1 | Out-String).Trim()
  } catch {
    Fail "No se pudo ejecutar Node: $($_.Exception.Message)"
  }
  Write-Log "Node: $nodeVersionText ($nodePath)"

  if ($nodeVersionText -match '^v?(\d+\.\d+\.\d+)$') {
    $nodeVersion = [version]$Matches[1]
  } else {
    Fail "No se pudo interpretar la versión de Node: $nodeVersionText"
  }
  if ($nodeVersion -lt [version]'22.12.0') {
    Fail "Node $nodeVersionText no es compatible; se requiere Node 22.12.0 o superior."
  }

  $serverEntry = Join-Path $RepoRoot 'backend\src\server.js'
  $indexPath = Join-Path $RepoRoot 'frontend\dist\index.html'
  if (-not (Test-Path -LiteralPath $serverEntry)) {
    Fail "No se encontró el servidor en $serverEntry."
  }
  if (-not (Test-Path -LiteralPath $indexPath)) {
    Fail "La interfaz no está construida: falta $indexPath. Ejecuta scripts\local\install.vbs o 'npm ci' y 'npm run build' en la raíz del proyecto."
  }

  $savedState = Read-State
  if ($savedState) {
    Write-Log "Estado guardado: PID $($savedState.pid), puerto $($savedState.port), inicio $($savedState.startedAt)."
    if (-not (Test-PortFree -Port $savedState.port) -and (Get-StudyTrackHealth -Port $savedState.port -TimeoutMs 3000 -Attempts 2)) {
      Open-ExistingStudyTrack -Port $savedState.port
    }
  } elseif (Test-Path -LiteralPath $StatePath) {
    Write-Log 'El estado guardado no es válido; se ignora durante el arranque.'
  }

  foreach ($port in $Ports) {
    if ($savedState -and $port -eq $savedState.port) { continue }
    if (Test-PortFree -Port $port) { continue }
    if (Get-StudyTrackHealth -Port $port -TimeoutMs 3000 -Attempts 2) {
      Open-ExistingStudyTrack -Port $port
    }
  }

  $selectedPort = 0
  foreach ($port in $Ports) {
    if (Test-PortFree -Port $port) {
      $selectedPort = $port
      break
    }
    Write-Log "El puerto $port está ocupado por otro proceso o servicio que no responde como StudyTrack; se prueba el siguiente."
  }
  if ($selectedPort -eq 0) {
    Fail 'Todos los puertos locales (27431-27435) están ocupados. No se inicia el servidor ni se abre el navegador.'
  }
  Write-Log "Puerto elegido: $selectedPort."

  try {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
  } catch {
    Fail "No se pudo crear la carpeta de datos ${DataDir}: $($_.Exception.Message)"
  }

  $stdoutLog = Join-Path $StateDir 'server.stdout.log'
  $stderrLog = Join-Path $StateDir 'server.stderr.log'
  try {
    Reset-LogFile -Path $stdoutLog
    Reset-LogFile -Path $stderrLog
  } catch {
    Fail "No se pudieron preparar los registros del servidor: $($_.Exception.Message)"
  }

  $env:HOST = '127.0.0.1'
  $env:PORT = [string]$selectedPort
  $env:STUDYTRACK_DEMO = 'false'
  $env:STUDYTRACK_DATA_DIR = $DataDir
  Write-Log "Datos locales: $DataDir"
  Write-Log "Variables: HOST=127.0.0.1, PORT=$selectedPort, STUDYTRACK_DEMO=false, max-old-space-size=192."

  $serverProcess = $null
  try {
    $serverProcess = Start-Process -FilePath $nodePath `
      -ArgumentList @('--max-old-space-size=192', 'backend\src\server.js') `
      -WorkingDirectory $RepoRoot `
      -WindowStyle Hidden `
      -RedirectStandardOutput $stdoutLog `
      -RedirectStandardError $stderrLog `
      -PassThru
  } catch {
    Fail "No se pudo iniciar node: $($_.Exception.Message)"
  }
  if ($null -eq $serverProcess) {
    Fail 'No se pudo iniciar el proceso del servidor.'
  }

  $startedAt = $null
  for ($attempt = 1; $attempt -le 3 -and $null -eq $startedAt; $attempt++) {
    try {
      $serverProcess.Refresh()
      $startedAt = $serverProcess.StartTime
    } catch {
      Start-Sleep -Milliseconds 200
    }
  }
  if ($null -eq $startedAt) {
    $startedAt = Get-Date
    Write-Log 'No se pudo leer la hora de inicio del proceso; se usa la hora actual.'
  }
  try {
    Save-State -TargetPid $serverProcess.Id -Port $selectedPort -StartedAt $startedAt
  } catch {
    try { Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue } catch { }
    Fail "No se pudo guardar el estado del lanzador: $($_.Exception.Message)"
  }

  $deadline = (Get-Date).AddSeconds(40)
  $healthy = $false
  while ((Get-Date) -lt $deadline) {
    if ($serverProcess.HasExited) { break }
    if (Get-StudyTrackHealth -Port $selectedPort -TimeoutMs 2500 -Attempts 1) {
      $healthy = $true
      break
    }
    Start-Sleep -Milliseconds 300
  }
  Start-Sleep -Milliseconds 200

  $stdoutText = (Read-SharedText -Path $stdoutLog).Trim()
  $stderrText = (Read-SharedText -Path $stderrLog).Trim()

  if (-not $healthy) {
    $exitCodeText = ''
    $exited = $false
    try {
      $serverProcess.Refresh()
      $exited = $serverProcess.HasExited
      if ($exited) { $exitCodeText = " (código $($serverProcess.ExitCode))" }
    } catch { }
    if (-not $exited) {
      try { Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue } catch { }
    }
    if (Test-Path -LiteralPath $StatePath) {
      Remove-Item -LiteralPath $StatePath -Force -ErrorAction SilentlyContinue
    }
    if ($stdoutText) { Write-Log "Salida del servidor: $stdoutText" }
    if ($stderrText) { Write-Log "Errores del servidor: $stderrText" }
    Fail "El servidor no respondió como StudyTrack en el puerto $selectedPort en 40 segundos$exitCodeText. Se ha detenido el proceso y se ha limpiado el estado."
  }

  if ($stdoutText) { Write-Log "Salida del servidor: $stdoutText" }
  if ($stderrText) { Write-Log "Errores del servidor: $stderrText" }
  Write-Log "Salud correcta: 200 {status: ok, app: StudyTrack} en http://127.0.0.1:$selectedPort/api/health."
  Write-Log "Servidor iniciado con PID $($serverProcess.Id) en el puerto $selectedPort."
  Write-Log "Abriendo el navegador en http://127.0.0.1:$selectedPort."
  Start-Process -FilePath "http://127.0.0.1:$selectedPort"
  exit 0
} catch {
  try { Write-Log "ERROR inesperado: $($_.Exception.Message)" } catch { }
  exit 1
}
