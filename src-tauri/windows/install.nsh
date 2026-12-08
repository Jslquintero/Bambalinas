; Stream Buddy y Bambalinas usan nombres de producto e identificadores distintos,
; así que el instalador de Tauri no reconoce la instalación anterior. Estos datos
; permiten localizarla y retirarla al instalar cualquier versión de Bambalinas.
!define LEGACY_PRODUCT "Stream Buddy"
!define LEGACY_BINARY "StreamBuddy.exe"
!define LEGACY_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Stream Buddy"
!define LEGACY_MANUPRODUCTKEY "Software\jslquintero\Stream Buddy"
!define LEGACY_DEFAULT_DIR "$LOCALAPPDATA\Programs\Stream Buddy"

Var LegacyDesktopShortcut
Var LegacyStartMenuShortcut

!macro NSIS_HOOK_PREINSTALL
  ; Reserve the default LocalAppData product directory for persistent user data.
  StrCmp $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}" 0 +3
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${PRODUCTNAME}"
  SetOutPath $INSTDIR

  ; Recuerda si el usuario tenía los accesos de Stream Buddy para dejar los de
  ; Bambalinas en su lugar. El modo /UPDATE no crea accesos por su cuenta.
  StrCpy $LegacyDesktopShortcut 0
  IfFileExists "$DESKTOP\${LEGACY_PRODUCT}.lnk" 0 legacy_no_desktop
    StrCpy $LegacyDesktopShortcut 1
  legacy_no_desktop:

  StrCpy $LegacyStartMenuShortcut 0
  IfFileExists "$SMPROGRAMS\${LEGACY_PRODUCT}.lnk" 0 legacy_no_start_menu
    StrCpy $LegacyStartMenuShortcut 1
  legacy_no_start_menu:

  ; Localiza la instalación anterior por la ruta que guarda Tauri y, si falta,
  ; por la ruta de Add/Remove Programs o por la carpeta predeterminada.
  ReadRegStr $0 HKCU "${LEGACY_MANUPRODUCTKEY}" ""
  ${If} $0 == ""
    ReadRegStr $0 HKCU "${LEGACY_UNINSTKEY}" "InstallLocation"
    StrCpy $1 $0 1
    ${If} $1 == '"'
      StrCpy $0 $0 "" 1
      StrCpy $0 $0 -1
    ${EndIf}
  ${EndIf}
  ${If} $0 == ""
    StrCpy $0 "${LEGACY_DEFAULT_DIR}"
  ${EndIf}

  IfFileExists "$0\uninstall.exe" 0 legacy_shortcuts
    DetailPrint "Quitando la instalacion anterior de Stream Buddy..."
    ; /S ejecuta el desinstalador sin preguntas y conserva los datos del
    ; usuario. _?= hace que ExecWait espere a que termine antes de continuar.
    ClearErrors
    ExecWait '"$0\uninstall.exe" /S _?=$0' $1
    Delete "$0\uninstall.exe"
    RMDir "$0"
  legacy_shortcuts:

  ; Quita los accesos aunque el desinstalador anterior no haya podido ejecutarse.
  Delete "$DESKTOP\${LEGACY_PRODUCT}.lnk"
  Delete "$DESKTOP\StreamBuddy.lnk"
  Delete "$SMPROGRAMS\${LEGACY_PRODUCT}.lnk"
  Delete "$SMPROGRAMS\StreamBuddy.lnk"

  ; Solo retira el registro de la versión anterior si ya no quedan archivos;
  ; así una desinstalación fallida sigue siendo reparable desde Aplicaciones.
  IfFileExists "$0\${LEGACY_BINARY}" legacy_done
    DeleteRegKey HKCU "${LEGACY_UNINSTKEY}"
    DeleteRegKey HKCU "${LEGACY_MANUPRODUCTKEY}"
  legacy_done:
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Reemplaza los accesos retirados. No se puede confiar en las funciones de
  ; Tauri para crearlos porque se saltan la creación con /UPDATE.
  ${If} $LegacyDesktopShortcut = 1
  ${OrIf} $LegacyStartMenuShortcut = 1
    StrCpy $R8 $UpdateMode
    StrCpy $UpdateMode 0
    ${If} $LegacyStartMenuShortcut = 1
      Call CreateOrUpdateStartMenuShortcut
    ${EndIf}
    ${If} $LegacyDesktopShortcut = 1
      Call CreateOrUpdateDesktopShortcut
    ${EndIf}
    StrCpy $UpdateMode $R8
  ${EndIf}

  ; Al actualizar sobre la misma carpeta, Explorer conserva el icono anterior
  ; en la caché. Avisa al shell para que vuelva a leer el icono del ejecutable
  ; y de los accesos directos recién actualizados.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
