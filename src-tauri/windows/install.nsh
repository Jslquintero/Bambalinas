!macro NSIS_HOOK_PREINSTALL
  ; Reserve the default LocalAppData product directory for persistent user data.
  StrCmp $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}" 0 +3
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${PRODUCTNAME}"
  SetOutPath $INSTDIR
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Al actualizar sobre la misma carpeta, Explorer conserva el icono anterior
  ; en la caché. Avisa al shell para que vuelva a leer el icono del ejecutable
  ; y de los accesos directos recién actualizados.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
