$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:Path="$HOME\.cargo\bin;$env:Path"
$env:CARGO_TARGET_DIR="$env:LOCALAPPDATA\LectorBuild"
$env:Path="$env:CARGO_TARGET_DIR\mingw64\bin;$env:Path"

if (!(Test-Path node_modules)) {
  npm.cmd ci
  if ($LASTEXITCODE) {exit $LASTEXITCODE}
}
npm.cmd run check
if ($LASTEXITCODE) {exit $LASTEXITCODE}
npm.cmd run build
if ($LASTEXITCODE) {exit $LASTEXITCODE}
node smoke.mjs
if ($LASTEXITCODE) {exit $LASTEXITCODE}
cargo test --locked --manifest-path src-tauri/Cargo.toml
if ($LASTEXITCODE) {exit $LASTEXITCODE}
cargo build --locked --manifest-path src-tauri/Cargo.toml
if ($LASTEXITCODE) {exit $LASTEXITCODE}
Copy-Item "$env:CARGO_TARGET_DIR\debug\WebView2Loader.dll" -Destination .\WebView2Loader.dll
Copy-Item "$env:CARGO_TARGET_DIR\debug\yachay.exe" -Destination .\Yachay-1.1.4.exe
