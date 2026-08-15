; ByeBut Family Agent - NSIS Installer Wrapper
; This script creates a self-extracting .exe that contains the MSI installer
; and automatically runs it after extraction

!define PRODUCT_NAME "ByeBut Family Agent"
!define PRODUCT_VERSION "1.0.0"
!define COMPANY_NAME "ByeBut"

; Modern UI
!include "MUI2.nsh"

; General settings
Name "${PRODUCT_NAME}"
OutFile "output\ByeButAgent_Setup.exe"
InstallDir "$TEMP\ByeButAgent_Install"
RequestExecutionLevel admin
ShowInstDetails show

; Interface settings
!define MUI_ABORTWARNING
!define MUI_ICON "installer-icon.ico"
!define MUI_UNICON "installer-icon.ico"

; Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_LANGUAGE "English"

; Installer sections
Section "Main Section" SEC01
  ; Set output path to the installation directory
  SetOutPath $INSTDIR
  
  ; Extract the MSI installer
  File "build\ByeButAgent.msi"
  
  ; Display installation message
  DetailPrint "Installing ByeBut Family Agent..."
  
  ; Execute the MSI installer silently
  ExecWait '"msiexec" /i "$INSTDIR\ByeButAgent.msi" /qn /norestart'
  
  ; Check if installation was successful
  IfErrors installation_failed installation_success
  
installation_success:
  DetailPrint "Installation completed successfully!"
  MessageBox MB_OK "ByeBut Family Agent has been installed successfully!"
  Goto installation_cleanup
  
installation_failed:
  DetailPrint "Installation failed!"
  MessageBox MB_OK|MB_ICONEXCLAMATION "Installation failed. Please try again or contact support."
  
installation_cleanup:
  ; Clean up extracted files
  Delete "$INSTDIR\ByeButAgent.msi"
  RMDir "$INSTDIR"
SectionEnd

; Functions
Function .onInit
  ; Check for running instances
  System::Call 'kernel32::CreateMutexA(i 0, i 0, t "ByeButAgentInstallerMutex") i .r1 ?e'
  Pop $R1
  StrCmp $R1 0 +3
    MessageBox MB_OK|MB_ICONEXCLAMATION "The installer is already running!"
    Abort
  
  ; Check for .NET Framework (optional, if needed)
  ; ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ; StrCmp $0 0 no_dotnet
  ; Goto dotnet_found
  
  ; no_dotnet:
  ; MessageBox MB_OK|MB_ICONEXCLAMATION ".NET Framework 4.0 or higher is required."
  ; Abort
  
  ; dotnet_found:
FunctionEnd

Function .onInstSuccess
  ; Optional: Launch the application after installation
  ; ExecShell "open" "http://127.0.0.1:8083"
FunctionEnd