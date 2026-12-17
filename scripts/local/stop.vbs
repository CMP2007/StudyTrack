Option Explicit

Dim shell, fso, scriptDir, psScript, command, exitCode
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "toggle.ps1")
command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & psScript & """ -StopOnly"

On Error Resume Next
exitCode = shell.Run(command, 0, True)
If Err.Number <> 0 Then
  MsgBox "No se pudo detener StudyTrack: " & Err.Description & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\studytrack.log"), vbCritical, "StudyTrack"
  WScript.Quit 1
End If
On Error GoTo 0

If exitCode <> 0 Then
  MsgBox "No se detuvo ningun proceso." & vbCrLf & _
         "El estado guardado puede haber caducado o el servidor no responder como StudyTrack." & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\studytrack.log"), vbCritical, "StudyTrack"
  WScript.Quit exitCode
End If
