Option Explicit

Dim shell, fso, scriptDir, psScript, command, exitCode
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "install.ps1")
command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & psScript & """"

On Error Resume Next
exitCode = shell.Run(command, 0, True)
If Err.Number <> 0 Then
  MsgBox "No se pudo instalar StudyTrack: " & Err.Description & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\install.log"), vbCritical, "StudyTrack"
  WScript.Quit 1
End If
On Error GoTo 0

If exitCode <> 0 Then
  MsgBox "StudyTrack no se pudo instalar o construir." & vbCrLf & _
         "Revisa el registro en " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\StudyTrack\install.log"), vbCritical, "StudyTrack"
  WScript.Quit exitCode
End If

MsgBox "StudyTrack instalado y construido correctamente." & vbCrLf & _
       "Se han creado o actualizado los accesos directos con el icono de StudyTrack." & vbCrLf & _
       "Usa StudyTrack del Escritorio para iniciar o detener la aplicación.", vbInformation, "StudyTrack"
