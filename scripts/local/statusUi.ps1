function Initialize-StatusUi {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
}

function New-StatusForm {
  param(
    [string]$Message,
    [switch]$BottomRight
  )

  Initialize-StatusUi

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'StudyTrack'
  if ($BottomRight) {
    $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
  } else {
    $form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
  }
  $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.ControlBox = $false
  $form.ShowInTaskbar = $true
  $form.TopMost = $true
  $form.ClientSize = New-Object System.Drawing.Size(420, 130)
  if ($BottomRight) {
    $workArea = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $left = [Math]::Max($workArea.Left, $workArea.Right - $form.Width - 24)
    $top = [Math]::Max($workArea.Top, $workArea.Bottom - $form.Height - 24)
    $form.Location = New-Object System.Drawing.Point($left, $top)
  }

  $label = New-Object System.Windows.Forms.Label
  $label.Text = $Message
  $label.Location = New-Object System.Drawing.Point(16, 14)
  $label.Size = New-Object System.Drawing.Size(388, 62)
  $label.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft
  $label.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $label.AutoEllipsis = $true

  $progress = New-Object System.Windows.Forms.ProgressBar
  $progress.Location = New-Object System.Drawing.Point(16, 88)
  $progress.Size = New-Object System.Drawing.Size(388, 20)
  $progress.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
  $progress.MarqueeAnimationSpeed = 30

  [void]$form.Controls.Add($label)
  [void]$form.Controls.Add($progress)

  # Los .vbs arrancan PowerShell con Run(..., 0), es decir, con SW_HIDE.
  # Windows aplica ese SW_HIDE al primer ShowWindow de la ventana y el primer
  # Show() no llega a verse; ocultar y volver a mostrar ya usa SW_SHOW normal.
  $form.Show()
  $form.Hide()
  $form.Show()
  $form.TopMost = $true
  $form.Activate()
  [System.Windows.Forms.Application]::DoEvents()

  return [pscustomobject]@{
    Form = $form
    Label = $label
    ShownAt = Get-Date
  }
}

function Set-StatusMessage {
  param($Status, [string]$Message)
  if ($null -eq $Status) { return }
  try {
    $Status.Label.Text = $Message
    $Status.Form.Refresh()
    [System.Windows.Forms.Application]::DoEvents()
  } catch { }
}

function Close-StatusForm {
  param($Status)
  if ($null -eq $Status) { return }
  try { $Status.Form.Close() } catch { }
  try { $Status.Form.Dispose() } catch { }
}

function Show-TransientInfo {
  param(
    [string]$Message,
    [int]$DurationMs = 2500
  )

  $status = $null
  try {
    $status = New-StatusForm -Message $Message -BottomRight
    $deadline = (Get-Date).AddMilliseconds($DurationMs)
    while ((Get-Date) -lt $deadline) {
      [System.Windows.Forms.Application]::DoEvents()
      Start-Sleep -Milliseconds 100
    }
  } catch {
    try {
      $shell = New-Object -ComObject WScript.Shell
      [void]$shell.Popup($Message, 3, 'StudyTrack', 64)
    } catch { }
  } finally {
    Close-StatusForm -Status $status
  }
}

function New-DialogOwner {
  Initialize-StatusUi
  $owner = New-Object System.Windows.Forms.Form
  $owner.Text = 'StudyTrack'
  $owner.TopMost = $true
  $owner.ShowInTaskbar = $false
  $owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedToolWindow
  $owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
  $owner.ClientSize = New-Object System.Drawing.Size(1, 1)
  $owner.Opacity = 0
  $owner.Show()
  $owner.Hide()
  $owner.Show()
  $owner.Activate()
  [System.Windows.Forms.Application]::DoEvents()
  return $owner
}

function Show-ConfirmDialog {
  param(
    [string]$Message,
    [switch]$Warning
  )
  $owner = $null
  $popupFlags = 4 + 32 + 256
  if ($Warning) { $popupFlags = 4 + 48 + 256 }
  try {
    $owner = New-DialogOwner
    $icon = [System.Windows.Forms.MessageBoxIcon]::Question
    if ($Warning) { $icon = [System.Windows.Forms.MessageBoxIcon]::Warning }
    $buttons = [System.Windows.Forms.MessageBoxButtons]::YesNo
    $defaultButton = [System.Windows.Forms.MessageBoxDefaultButton]::Button2
    $result = [System.Windows.Forms.MessageBox]::Show($owner, $Message, 'StudyTrack', $buttons, $icon, $defaultButton)
    return $result -eq [System.Windows.Forms.DialogResult]::Yes
  } catch {
    try {
      $shell = New-Object -ComObject WScript.Shell
      $result = $shell.Popup($Message, 0, 'StudyTrack', $popupFlags)
      return $result -eq 6
    } catch {
      return $false
    }
  } finally {
    if ($null -ne $owner) {
      try { $owner.Close() } catch { }
      try { $owner.Dispose() } catch { }
    }
  }
}

function Confirm-Stop {
  param([int]$Port)
  return Show-ConfirmDialog -Message "StudyTrack está en marcha en http://127.0.0.1:$Port.`r`n¿Quieres detenerla?"
}

function Confirm-Uninstall {
  param([string]$StateDir)
  $message = "¿Desinstalar StudyTrack definitivamente?`r`n`r`nSe eliminarán:`r`n- node_modules y frontend\dist del proyecto`r`n- $StateDir (estado, registros y datos locales)`r`n`r`nLos datos locales se perderán sin posibilidad de recuperarlos.`r`nSi StudyTrack está en marcha, se detendrá antes de borrar."
  return Show-ConfirmDialog -Message $message -Warning
}

function Show-ErrorDialog {
  param([string]$Message)
  $owner = $null
  try {
    $owner = New-DialogOwner
    [void][System.Windows.Forms.MessageBox]::Show(
      $owner,
      $Message,
      'StudyTrack',
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Error,
      [System.Windows.Forms.MessageBoxDefaultButton]::Button1
    )
  } catch {
    try {
      $shell = New-Object -ComObject WScript.Shell
      [void]$shell.Popup($Message, 0, 'StudyTrack', 16)
    } catch { }
  } finally {
    if ($null -ne $owner) {
      try { $owner.Close() } catch { }
      try { $owner.Dispose() } catch { }
    }
  }
}
