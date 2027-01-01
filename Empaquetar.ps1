param([string]$YachayExe, [switch]$SoloPortable)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
. "$PSScriptRoot\Version.ps1"
$release = Get-YachayVersion
if (!$YachayExe) { $YachayExe = "Yachay-$release.exe" }
Assert-YachayExecutable $YachayExe $release
Add-Type -AssemblyName System.IO.Compression.FileSystem
$work=Join-Path $PSScriptRoot (".folio-build-"+[guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
$oldTemp=$env:TEMP
$oldTmp=$env:TMP
try {
$env:TEMP=$work
$env:TMP=$work
$stage=Join-Path $work 'files'
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item -LiteralPath $YachayExe -Destination "$stage\Yachay.exe"
Copy-Item WebView2Loader.dll,README.md,GUIA.md,CHANGELOG.md,ROADMAP.md $stage
New-Item -ItemType Directory -Path "$stage\docs" | Out-Null
Copy-Item docs/manga.png,docs/descubre.png "$stage\docs"
if (!$SoloPortable) {
[IO.Compression.ZipFile]::CreateFromDirectory($stage,"$work\payload.zip")
$exe="$work\Yachay-Setup-$release.exe"
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
'[assembly: System.Reflection.AssemblyVersion("{0}")]' -f $release | Set-Content -LiteralPath "$work\Version.cs" -Encoding ASCII
& $compiler /nologo /target:winexe /win32icon:src-tauri/icons/icon.ico /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll "/resource:$work\payload.zip,Yachay.Payload" "/out:$exe" Setup.cs "$work\Version.cs"
if($LASTEXITCODE){throw 'Error al compilar Setup'}
$test=Start-Process -FilePath $exe -ArgumentList '/verify' -Wait -PassThru -WindowStyle Hidden
if($test.ExitCode){throw 'Error al verificar Setup'}
}
New-Item -ItemType File -Path "$stage\portable.flag" | Out-Null
$portable="$work\Yachay-Portable-$release.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($stage,$portable)
$zip=[IO.Compression.ZipFile]::OpenRead($portable)
try{
 foreach($entry in $zip.Entries){if($entry.FullName -match "^models/"){throw "El paquete base contiene modelos"};$stream=$entry.Open();try{$stream.CopyTo([IO.Stream]::Null)}finally{$stream.Dispose()}}
 if(!$zip.GetEntry('portable.flag') -or !$zip.GetEntry('Yachay.exe')){throw 'ZIP incompleto'}
}finally{$zip.Dispose()}
$out=New-Item -ItemType Directory -Force -Path "entregas\v$release"
if (!$SoloPortable) { Copy-Item $exe $out.FullName }
Copy-Item $portable $out.FullName
Get-ChildItem $out.FullName | Select-Object Name,Length
} finally {
 $env:TEMP=$oldTemp
 $env:TMP=$oldTmp
 $target = Get-Item -LiteralPath $work
 if ($target.Parent.FullName -eq (Get-Item -LiteralPath $PSScriptRoot).FullName -and $target.Name -match '^\.folio-build-[a-f0-9-]{36}$' -and !($target.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  Remove-Item -LiteralPath $target.FullName -Recurse -Force
 }
}
