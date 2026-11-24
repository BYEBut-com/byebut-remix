; ByeBut Agent — Instalador para Windows (Inno Setup 6)
;
; Genera output\ByeButAgent-Setup.exe — wizard de instalación:
; Bienvenida → Carpeta → Instalando → Finalizar (auto-arranca el agente).
;
; Prerequisito: ..\dist\ByeButAgent.exe debe existir (correr antes
; `python -m PyInstaller ByeButAgent.spec --clean --noconfirm` desde device-agent/).
;
; Compilar:  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" ByebutAgent.iss
;
; Notas de diseño:
; - PrivilegesRequired=admin: el agente necesita admin para crear reglas en
;   Windows Firewall (windows_enforcement.py usa netsh advfirewall).
; - El backend URL NO va hardcodeado en el exe: el instalador lo escribe en
;   HKLM\Software\ByeBut\BackendUrl y el agente lo lee al arrancar
;   (main.py::_registry_backend_url). Así el mismo Setup.exe sirve para
;   dev/staging/prod cambiando solo esta constante.
; - Persistencia: tarea programada "ByeButAgent" ONLOGON /rl highest /it —
;   arranca elevado y visible en la sesión del usuario (bandeja + firewall).

#define AppName "ByeBut Agent"
#define AppVersion "1.0.0"
#define AppPublisher "ByeBut"
#define BackendUrl "https://byebut-remix-production.up.railway.app"
#define AgentExe "..\dist\ByeButAgent.exe"

[Setup]
AppId={{7B3F9E2A-1C4D-4E8F-A6B5-9D0C2E4F8A1B}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\ByeBut
DefaultGroupName={#AppName}
PrivilegesRequired=admin
OutputDir=output
OutputBaseFilename=ByeButAgent-Setup-v{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\ByeButAgent.exe
CloseApplications=yes
; TODO: agregar assets\byebut-icon.ico y descomentar SetupIconFile
UninstallDisplayName={#AppName}

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
Source: "{#AgentExe}"; DestDir: "{app}"; Flags: ignoreversion

[Registry]
; Backend URL leído por el agente al arrancar (fallback: localhost en dev)
Root: HKLM; Subkey: "Software\ByeBut"; ValueType: string; \
  ValueName: "BackendUrl"; ValueData: "{#BackendUrl}"; Flags: uninsdeletevalue

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\ByeButAgent.exe"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\ByeButAgent.exe"; \
  Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Crear un acceso directo en el Escritorio"; \
  GroupDescription: "Accesos directos:"

[Run]
; Tarea programada elevada al inicio de sesión: persistencia + privilegios
; de admin para Windows Firewall. /it = visible en la sesión del usuario.
Filename: "schtasks.exe"; \
  Parameters: "/create /f /tn ""ByeButAgent"" /tr ""\""{app}\ByeButAgent.exe\"""" /sc onlogon /rl highest /it"; \
  Flags: runhidden waituntilterminated; \
  StatusMsg: "Configurando inicio automático..."

; Arranque inmediato post-instalación (corre la tarea ya creada)
Filename: "schtasks.exe"; Parameters: "/run /tn ""ByeButAgent"""; \
  Flags: runhidden waituntilterminated; \
  StatusMsg: "Iniciando {#AppName}..."

[UninstallRun]
Filename: "taskkill.exe"; Parameters: "/f /im ByeButAgent.exe"; \
  Flags: runhidden waituntilterminated; RunOnceId: "KillAgent"
Filename: "schtasks.exe"; Parameters: "/delete /tn ""ByeButAgent"" /f"; \
  Flags: runhidden waituntilterminated; RunOnceId: "RemoveTask"
