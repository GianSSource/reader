# Keep the version used by the updater, Cargo and Windows packaging in sync.
function Get-YachayVersion {
    $config = Get-Content -LiteralPath "$PSScriptRoot\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json
    $release = [string]$config.version
    if ($release -notmatch '^\d+\.\d+\.\d+$') { throw 'Version de Tauri no valida.' }
    $manifest = Get-Content -LiteralPath "$PSScriptRoot\src-tauri\Cargo.toml" -Raw
    $lock = Get-Content -LiteralPath "$PSScriptRoot\src-tauri\Cargo.lock" -Raw
    $package = [regex]::Match($manifest, '(?ms)^\[package\]\s*(.*?)(?=^\[|\z)').Groups[1].Value
    $cargoVersion = [regex]::Match($package, '(?m)^version\s*=\s*"([^"]+)"').Groups[1].Value
    $lockedVersion = [regex]::Match($lock, '(?m)^name\s*=\s*"yachay"\s+version\s*=\s*"([^"]+)"').Groups[1].Value
    if ($release -ne $cargoVersion -or $release -ne $lockedVersion) {
        throw "Versiones distintas. Tauri $release, Cargo $cargoVersion, Cargo.lock $lockedVersion."
    }
    return $release
}

function Assert-YachayExecutable([string]$Path, [string]$Release) {
    $binary = Get-Item -LiteralPath $Path -ErrorAction Stop
    if ($binary.VersionInfo.ProductVersion -ne $Release) {
        throw "Se esperaba Yachay $Release. Comprueba el ejecutable $Path."
    }
}
