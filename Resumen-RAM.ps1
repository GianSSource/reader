param(
    [Parameter(Mandatory)][string]$Csv
)
$ErrorActionPreference = "Stop"
$rows = @(Import-Csv -LiteralPath $Csv)
if ($rows.Count -lt 2) { throw "Se necesitan al menos dos muestras de Medir-RAM.ps1." }
$columns = "Seconds","AppPrivateMiB","WebPrivateMiB","AppWorkingMiB","WebWorkingMiB","AppCpuSeconds","WebCpuSeconds"
foreach ($name in $columns) {
    if ($name -notin $rows[0].PSObject.Properties.Name) { throw "Falta la columna $name." }
}
$previous = $null
$cpu = 0.0
$duration = 0.0
$intervalCpu = [Collections.Generic.List[double]]::new()
$privateSamples = foreach ($row in $rows) {
    foreach ($name in $columns) {
        $row.$name = [double]::Parse($row.$name, [Globalization.CultureInfo]::InvariantCulture)
    }
    if ($previous) {
        $elapsed = $row.Seconds - $previous.Seconds
        if ($elapsed -le 0) { throw "El tiempo de las muestras debe ser creciente." }
        $app = $row.AppCpuSeconds - $previous.AppCpuSeconds
        $web = $row.WebCpuSeconds - $previous.WebCpuSeconds
        # El contador acumulado puede retroceder si termina un proceso WebView2.
        if ($app -ge 0 -and $web -ge 0) {
            $duration += $elapsed
            $cpu += $app + $web
            $intervalCpu.Add(100 * ($app + $web) / $elapsed)
        }
    }
    $previous = $row
    $row.AppPrivateMiB + $row.WebPrivateMiB
}
$intervalCpu.Sort()
$stats = $privateSamples | Measure-Object -Average -Maximum
[pscustomobject]@{
    Muestras = $rows.Count
    Segundos = [math]::Round($rows[-1].Seconds - $rows[0].Seconds, 1)
    PrivadaMediaMiB = [math]::Round($stats.Average, 1)
    PrivadaPicoMiB = [math]::Round($stats.Maximum, 1)
    PrivadaFinalMiB = [math]::Round($privateSamples[-1], 1)
    CpuPorcentajeUnNucleo = if ($duration -gt 0) { [math]::Round(100 * $cpu / $duration, 2) }
    CpuPicoPorcentajeUnNucleo = if ($intervalCpu.Count) { [math]::Round($intervalCpu[-1], 2) }
    CpuP95PorcentajeUnNucleo = if ($intervalCpu.Count) { [math]::Round($intervalCpu[[math]::Ceiling(0.95 * $intervalCpu.Count) - 1], 2) }
    SegundosCpuValidos = [math]::Round($duration, 1)
}
