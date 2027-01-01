param([ValidateSet("translation","semantic","both")][string]$Module="both")
$ErrorActionPreference="Stop"
$assets=Get-Content -LiteralPath "$PSScriptRoot\modulos.json" -Raw | ConvertFrom-Json
foreach ($asset in $assets) {
    if ($asset.group -eq "chat") { continue }
    if ($asset.group -ne "runtime" -and $Module -notin @("both",$asset.group)) { continue }
    $target=Join-Path "$PSScriptRoot\models" $asset.path
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $asset.sha256) { continue }
    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
    curl.exe -q -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 1200 $asset.url -o "$target.part"
    if ($LASTEXITCODE -or (Get-FileHash -LiteralPath "$target.part").Hash -ne $asset.sha256) { throw "Descarga inválida de $($asset.path)" }
    Move-Item -LiteralPath "$target.part" -Destination $target -Force
}
