[Setup]
AppId=WarmLink.Relief
AppName=WarmLink
AppVersion=1.0.0
DefaultDirName={localappdata}\Programs\WarmLink
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
UninstallDisplayIcon={app}\WarmLink.exe
SetupIconFile=WarmLink.ico
OutputDir=out
OutputBaseFilename=WarmLink-Windows
WizardStyle=modern
Compression=lzma
[Files]
Source: "WarmLink.exe"; DestDir: "{app}"; Flags: ignoreversion
[Icons]
Name: "{userprograms}\WarmLink"; Filename: "{app}\WarmLink.exe"
Name: "{userdesktop}\WarmLink"; Filename: "{app}\WarmLink.exe"
[Run]
Filename: "{app}\WarmLink.exe"; Description: "Open WarmLink"; Flags: postinstall nowait skipifsilent
