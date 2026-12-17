param([switch]$StopOnly)

$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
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

function Show-Info {
  param([string]$Message)
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $buttons = [System.Windows.Forms.MessageBoxButtons]::OK
    $icon = [System.Windows.Forms.MessageBoxIcon]::Information
    [void][System.Windows.Forms.MessageBox]::Show($Message, 'StudyTrack', $buttons, $icon)
  } catch {
    try {
      $shell = New-Object -ComObject WScript.Shell
      [void]$shell.Popup($Message, 0, 'StudyTrack', 64)
    } catch { }
  }
}

function Confirm-Stop {
  param([int]$Port)
  $message = "StudyTrack está en marcha en http://127.0.0.1:$Port.`r`n¿Quieres detenerla?"
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $buttons = [System.Windows.Forms.MessageBoxButtons]::YesNo
    $icon = [System.Windows.Forms.MessageBoxIcon]::Question
    $defaultButton = [System.Windows.Forms.MessageBoxDefaultButton]::Button2
    $result = [System.Windows.Forms.MessageBox]::Show($message, 'StudyTrack', $buttons, $icon, $defaultButton)
    return $result -eq [System.Windows.Forms.DialogResult]::Yes
  } catch {
    try {
      $shell = New-Object -ComObject WScript.Shell
      $result = $shell.Popup($message, 0, 'StudyTrack', 4 + 32 + 256)
      return $result -eq 6
    } catch {
      return $false
    }
  }
}

function New-StatusForm {
  param([string]$Message)
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'StudyTrack'
  $form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
  $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.ControlBox = $false
  $form.TopMost = $true
  $form.ClientSize = New-Object System.Drawing.Size(380, 120)

  $label = New-Object System.Windows.Forms.Label
  $label.Text = $Message
  $label.Location = New-Object System.Drawing.Point(16, 14)
  $label.Size = New-Object System.Drawing.Size(348, 52)
  $label.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft
  $label.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $label.AutoEllipsis = $true

  $progress = New-Object System.Windows.Forms.ProgressBar
  $progress.Location = New-Object System.Drawing.Point(16, 78)
  $progress.Size = New-Object System.Drawing.Size(348, 20)
  $progress.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
  $progress.MarqueeAnimationSpeed = 30

  [void]$form.Controls.Add($label)
  [void]$form.Controls.Add($progress)
  $form.Show()
  [System.Windows.Forms.Application]::DoEvents()
  return $form
}

function Invoke-LauncherScript {
  param(
    [string]$ScriptName,
    [string]$Message = '',
    [bool]$ShowIndicator = $true
  )

  $powerShellExe = Join-Path $PSHOME 'powershell.exe'
  if (-not (Test-Path -LiteralPath $powerShellExe)) { $powerShellExe = 'powershell.exe' }
  $target = Join-Path $ScriptDir $ScriptName
  if (-not (Test-Path -LiteralPath $target)) {
    throw "No se encontró el script $target."
  }

  $form = $null
  if ($ShowIndicator -and -not [string]::IsNullOrWhiteSpace($Message)) {
    try {
      $form = New-StatusForm -Message $Message
    } catch {
      $form = $null
      Write-ToggleLog "No se pudo mostrar el indicador visual: $($_.Exception.Message)"
    }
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
      if ($null -ne $form) {
        try { [System.Windows.Forms.Application]::DoEvents() } catch { }
      }
      Start-Sleep -Milliseconds 100
    }
    $process.WaitForExit()
    return $process.ExitCode
  } finally {
    if ($null -ne $form) {
      try { $form.Close() } catch { }
      try { $form.Dispose() } catch { }
    }
    if ($null -ne $process) {
      try { $process.Dispose() } catch { }
    }
  }
}

$mutex = $null
$hasHandle = $false
$exitCode = 0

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
    Show-Info 'StudyTrack se está iniciando o deteniendo. Espera a que termine y vuelve a intentarlo.'
    $exitCode = 0
  } else {
    $port = Read-StatePort
    $isRunning = $port -gt 0 -and (Test-StudyTrackHealth -Port $port)

    if ($isRunning) {
      if (Confirm-Stop -Port $port) {
        $message = "Deteniendo StudyTrack...`r`nEspera mientras se cierra el servidor."
        $exitCode = Invoke-LauncherScript -ScriptName 'stop.ps1' -Message $message -ShowIndicator $true
      } else {
        Write-ToggleLog 'Detención cancelada por el usuario.'
        $exitCode = 0
      }
    } elseif ($StopOnly) {
      $exitCode = Invoke-LauncherScript -ScriptName 'stop.ps1' -ShowIndicator $false
    } else {
      $message = "Iniciando StudyTrack...`r`nEspera mientras se prepara la aplicación."
      $exitCode = Invoke-LauncherScript -ScriptName 'start.ps1' -Message $message -ShowIndicator $true
    }
  }
} catch {
  Write-ToggleLog "ERROR en toggle.ps1: $($_.Exception.Message)"
  $exitCode = 1
} finally {
  if ($hasHandle -and $null -ne $mutex) {
    try { $mutex.ReleaseMutex() } catch { }
  }
  if ($null -ne $mutex) {
    try { $mutex.Dispose() } catch { }
  }
}

exit $exitCode
