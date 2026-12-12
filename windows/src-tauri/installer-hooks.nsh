; Quill Calculator installer hooks (Tauri NSIS). Copyright (C) 2026 Noel Chan. SPDX-License-Identifier: GPL-3.0-or-later
;
; Up to version 1.0.11 the app was called "Natural Display Calculator". Tauri keys each install by its
; product name, so without this the new name would install beside the old one. Before installing, this
; silently runs the old version's own uninstaller, if there is one. It does not pass /DELETEAPPDATA, so
; settings and graphs (kept under the unchanged app identifier) are left in place for the new version.

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Natural Display Calculator" "InstallLocation"
  ${If} $R0 != ""
    ; Tauri stores the location in quotes: strip them.
    StrCpy $R1 $R0 1
    ${If} $R1 == '"'
      StrCpy $R0 $R0 "" 1
      StrCpy $R0 $R0 -1
    ${EndIf}
    ${If} ${FileExists} "$R0\uninstall.exe"
      DetailPrint "Removing the earlier version installed as Natural Display Calculator"
      ; _?= runs the uninstaller in place, so ExecWait really waits for it to finish.
      ExecWait '"$R0\uninstall.exe" /S _?=$R0'
      Delete "$R0\uninstall.exe"
      RMDir "$R0"
    ${EndIf}
  ${EndIf}
!macroend
