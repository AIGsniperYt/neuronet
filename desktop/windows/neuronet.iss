#define AppName "NeuroNet"
#define AppVersion GetEnv("NEURONET_APP_VERSION")
#define StageDir GetEnv("NEURONET_STAGE_DIR")
#define OutputDir GetEnv("NEURONET_OUTPUT_DIR")

#if AppVersion == ""
  #error "NEURONET_APP_VERSION must be set."
#endif
#if StageDir == ""
  #error "NEURONET_STAGE_DIR must be set."
#endif
#if OutputDir == ""
  #error "NEURONET_OUTPUT_DIR must be set."
#endif

[Setup]
AppId={{C4A9F8E1-5D3B-4F8A-9B31-7C2D8E6A104F}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=AIGsniperYt
DefaultDirName={localappdata}\Programs\NeuroNet
DefaultGroupName=NeuroNet
PrivilegesRequired=lowest
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
UninstallDisplayName=NeuroNet
UninstallDisplayIcon={app}\bin\neuronet.png
OutputDir={#OutputDir}
OutputBaseFilename=NeuroNet-Setup-{#AppVersion}-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
DisableProgramGroupPage=yes

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Files]
Source: "{#StageDir}\bin\*"; DestDir: "{app}\bin"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\share\neuronet\frontend\*"; DestDir: "{app}\share\neuronet\frontend"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\redist\VC_redist.x64.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall

[Icons]
Name: "{group}\NeuroNet"; Filename: "{app}\bin\neuronet-desktop.exe"; WorkingDir: "{app}\bin"
Name: "{autodesktop}\NeuroNet"; Filename: "{app}\bin\neuronet-desktop.exe"; WorkingDir: "{app}\bin"; Tasks: desktopicon

[Run]
Filename: "{tmp}\VC_redist.x64.exe"; Parameters: "/install /quiet /norestart"; StatusMsg: "Installing Microsoft Visual C++ Runtime..."; Flags: runhidden waituntilterminated; Check: not IsVCRedistInstalled
Filename: "{app}\bin\neuronet-desktop.exe"; Description: "Launch NeuroNet"; Flags: postinstall nowait skipifsilent

[Code]
function IsVCRedistInstalled: Boolean;
var
  Installed: Cardinal;
begin
  Result := RegQueryDWordValue(HKLM64,
    'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64',
    'Installed', Installed) and (Installed = 1);
end;
