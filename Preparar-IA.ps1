# llama.cpp (MIT) y Qwen2.5-1.5B-Instruct (Apache-2.0)
$ErrorActionPreference="Stop"
$dir=Join-Path $PSScriptRoot "models\intelligence"
New-Item -ItemType Directory -Path $dir -Force |Out-Null
$zip=Join-Path $dir 'llama-b9000.zip'
if(!(Test-Path -LiteralPath $zip) -or (Get-FileHash -LiteralPath $zip).Hash -ne '8294e287933d3212aa93a32e1ceb800722bede14d9692d405679d4ba77cf05db'){
    curl.exe -fsSL --retry 2 --max-time 180 'https://github.com/ggml-org/llama.cpp/releases/download/b9000/llama-b9000-bin-win-cpu-x64.zip' -o $zip
    if($LASTEXITCODE -or (Get-FileHash -LiteralPath $zip).Hash -ne '8294e287933d3212aa93a32e1ceb800722bede14d9692d405679d4ba77cf05db'){throw "No se pudo verificar el motor"}
}
Expand-Archive -LiteralPath $zip -DestinationPath "$dir\b9000" -Force
$target=Join-Path $dir 'qwen2.5-1.5b-instruct-q4_k_m.gguf'
$hash='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
if(!(Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target).Hash -ne $hash){
    curl.exe -fsSL --retry 2 --max-time 720 "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf" -o "$target.part"
    if($LASTEXITCODE -or (Get-FileHash -LiteralPath "$target.part").Hash -ne $hash){throw "No se pudo verificar Qwen"}
    Move-Item -LiteralPath "$target.part" -Destination $target -Force
}
Get-Item $target |Select-Object Name,Length