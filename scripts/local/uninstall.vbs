Option Explicit

Dim shell, fso, scriptDir, psScript, command, exitCode
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "uninstall.ps1")
command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & psScript & """"

On Error Resume Next
exitCode = shell.Run(command, 0, True)
If Err.Number <> 0 Then
  MsgBox "No se pudo desinstalar StudyTrack: " & Err.Description & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\uninstall.log"), vbCritical, "StudyTrack"
  WScript.Quit 1
End If
On Error GoTo 0

' Codigos de uninstall.ps1: 3 = cancelado por el usuario, 2 = fallo ya mostrado en pantalla.
If exitCode = 3 Then
  WScript.Quit 0
End If
If exitCode = 2 Then
  WScript.Quit exitCode
End If
If exitCode <> 0 Then
  MsgBox "No se pudo desinstalar StudyTrack." & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\uninstall.log"), vbCritical, "StudyTrack"
  WScript.Quit exitCode
End If

MsgBox "StudyTrack desinstalado correctamente." & vbCrLf & _
       "Se han eliminado las dependencias, la interfaz construida y los datos locales." & vbCrLf & _
       "Borra a mano el acceso directo del escritorio y la carpeta del proyecto." & vbCrLf & _
       "Las caches de npm y Playwright no se han modificado.", vbInformation, "StudyTrack"
