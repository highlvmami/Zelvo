!macro customUnInstall
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Zelvo"
  DeleteRegKey HKCU "Software\Classes\ZelvoURL"
  DeleteRegKey HKCU "Software\Classes\ZelvoHTML"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Zelvo"
!macroend
