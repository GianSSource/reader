param(
    [Parameter(Mandatory)][int]$AppId,
    [ValidateRange(1,1440)][int]$Minutes = 30,
    [ValidateRange(2,300)][int]$Interval = 15,
    [string]$Csv = (Join-Path $env:TEMP ("Yachay-RAM-" + [guid]::NewGuid() + ".csv"))
)
$ErrorActionPreference = "Stop"
$main = Get-Process -Id $AppId
if ($main.ProcessName -notmatch '^yachay(?:-|$)') { throw "Selecciona el proceso de Yachay." }
if (Test-Path -LiteralPath $Csv) { throw "El archivo de salida ya existe." }
$timer = [Diagnostics.Stopwatch]::StartNew()
Write-Output "CSV $Csv"
while (!$main.HasExited -and $timer.Elapsed.TotalMinutes -lt $Minutes) {
    $children = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -Property ProcessId,ParentProcessId
    $ids = [Collections.Generic.HashSet[int]]::new()
    [void]$ids.Add($AppId)
    do {
        $count = $ids.Count
        foreach ($child in $children) {
            if ($ids.Contains($child.ParentProcessId)) { [void]$ids.Add($child.ProcessId) }
        }
    } while ($ids.Count -gt $count)
    if ($main.HasExited) { break }
    $webPrivate = $webWorking = $webCpu = 0
    foreach ($id in $ids) {
        if ($id -eq $AppId) { continue }
        $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq "msedgewebview2") {
            $webPrivate += $proc.PrivateMemorySize64
            $webWorking += $proc.WorkingSet64
            $webCpu += $proc.CPU
        }
    }
    $main.Refresh()
    if ($main.HasExited) { break }
    $row = [pscustomobject]@{
        Seconds = [math]::Round($timer.Elapsed.TotalSeconds,1)
        AppPrivateMiB = [math]::Round($main.PrivateMemorySize64 / 1MB,1)
        WebPrivateMiB = [math]::Round($webPrivate / 1MB,1)
        AppWorkingMiB = [math]::Round($main.WorkingSet64 / 1MB,1)
        WebWorkingMiB = [math]::Round($webWorking / 1MB,1)
        AppCpuSeconds = [math]::Round($main.CPU,2)
        WebCpuSeconds = [math]::Round($webCpu,2)
    }
    $row | Export-Csv -LiteralPath $Csv -NoTypeInformation -Append
    Start-Sleep -Seconds $Interval
}
