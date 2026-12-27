Set-Location $PSScriptRoot
$ErrorActionPreference='Stop'
$base='https://huggingface.co/Xenova/opus-mt-en-es/resolve/main'
$dir=Join-Path $PWD 'models\Xenova\opus-mt-en-es'
New-Item -Force -ItemType Directory "$dir\onnx" | Out-Null
$meta=(Invoke-RestMethod 'https://huggingface.co/api/models/Xenova/opus-mt-en-es?blobs=true')
foreach($file in @('config.json','generation_config.json','tokenizer_config.json','tokenizer.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx')){
$target=Join-Path $dir $file
$item=$meta.siblings | Where-Object rfilename -eq $file
if(!(Test-Path $target) -or (Get-Item $target).Length -ne $item.size){
curl.exe -fsSL --retry 2 "$base/$file" -o "$target.part"
if($LASTEXITCODE -or (Get-Item "$target.part").Length -ne $item.size){throw "Error $file"}
if($item.lfs.sha256 -and (Get-FileHash "$target.part").Hash -ne $item.lfs.sha256){throw "Hash $file"}
Move-Item "$target.part" $target -Force
}
}

# Modelo multilingüe que usa la búsqueda semántica local.
$base='https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900'
$dir=Join-Path $PWD 'models\Xenova\paraphrase-multilingual-MiniLM-L12-v2'
New-Item -ItemType Directory -Force -Path "$dir\onnx" | Out-Null
$hashes=@{
 "config.json"="05B570BFF786FAA5C4604152AA16F19F77ED6DFC31E47DD0F3DD987078693AC7"
 "tokenizer_config.json"="3F5961B9AC86288CCCDB97F32FB848D6187C78E1603958C53F3EA1F296B7D8A2"
 "tokenizer.json"="B60B6B43406A48BF3638526314F3D232D97058BC93472FF2DE930D43686FA441"
 "onnx/model_quantized.onnx"="66FC00F5F29AFCAFF34092E1BDD20008CA3918265A82FB9695A551E510CC4EBC"
 "README.md"="1FACA2377FB36A7C5EE603FFDD170CF93126BE37E7B3B422D319B8ED34081E73"
}
foreach($file in $hashes.Keys){
 $target=Join-Path $dir $file
 if((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $hashes[$file]){continue}
 curl.exe -fsSL --retry 2 "$base/$file" -o "$target.part"
 if($LASTEXITCODE -or (Get-FileHash -LiteralPath "$target.part").Hash -ne $hashes[$file]){throw "Descarga inválida de $file"}
 Move-Item -LiteralPath "$target.part" -Destination $target -Force
}
Copy-Item -LiteralPath "node_modules/@huggingface/transformers/LICENSE" -Destination "$dir/LICENSE"
