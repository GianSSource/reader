[CmdletBinding(SupportsShouldProcess)]
param(
  [ValidatePattern('^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$')]
  [string]$Version,
  [switch]$SoloConsultar
)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
  $repo = 'https://github.com/GianSSource/yachay-reader.git'
  $current = [version](Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json).version
  $refs = git ls-remote --refs --tags $repo
  if ($LASTEXITCODE) { throw 'No se pudo consultar GitHub.' }
  $tags = foreach ($ref in $refs) {
    if ($ref -cmatch '^([a-f0-9]{40})\s+refs/tags/(v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*))$') {
      [pscustomobject]@{ Tag=$Matches[2]; Id=$Matches[1]; Number=[version]$Matches[2].Substring(1) }
    }
  }
  $target = $tags | Where-Object { !$Version -or $_.Tag -ceq $Version } |
    Sort-Object Number -Descending | Select-Object -First 1
  if (!$target) { throw 'No se encontro la etiqueta estable en GitHub.' }
  Write-Output "Yachay local v$current | GitHub $($target.Tag)"
  if ($SoloConsultar) { return }
  if ((git remote get-url origin) -cne $repo -or (git branch --show-current) -cne 'main') {
    throw 'Usa la rama main del repositorio oficial.'
  }
  $status = git status --porcelain
  if ($LASTEXITCODE -or $status) { throw 'Comprueba el estado de Git y guarda tus cambios primero.' }
  if ($target.Number -le $current) { Write-Output 'No hay una version posterior seleccionada.'; return }
  if (!$PSCmdlet.ShouldProcess($PSScriptRoot,"Actualizar Yachay a $($target.Tag)")) { return }
  git fetch --no-tags $repo refs/heads/main:refs/remotes/origin/main "refs/tags/$($target.Tag):refs/tags/$($target.Tag)"
  if ($LASTEXITCODE) { throw 'Error al descargar la version.' }
  if ((git rev-parse "refs/tags/$($target.Tag)") -cne $target.Id) { throw 'Etiqueta modificada.' }
  $commit = git rev-parse "$($target.Id)^{commit}"
  if ($LASTEXITCODE) { throw 'Etiqueta invalida.' }
  git merge-base --is-ancestor $commit refs/remotes/origin/main
  if ($LASTEXITCODE) { throw 'La version no pertenece a main.' }
  git merge-base --is-ancestor HEAD $commit
  if ($LASTEXITCODE) { throw 'El historial local ha divergido.' }
  git merge --ff-only $commit
  if ($LASTEXITCODE) { throw 'No se pudo actualizar la copia local.' }
  Write-Output 'Codigo actualizado. Ejecuta .\Compilar.ps1 para generar el ejecutable.'
} finally {
  Pop-Location
}
