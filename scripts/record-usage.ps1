# Execute from a linked worktree after logging in with the provider's CLI.
# Updates only measured totals. Configured alert thresholds always take precedence.
param([string]$CloudBaseCli, [string]$EnvironmentId)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
function Convert-UsageNumber([double]$Value) {
    if (-not [double]::IsFinite($Value) -or $Value -lt 0) { throw 'Unexpected usage value' }
    $Value.ToString("0.#########", [cultureinfo]::InvariantCulture)
}
if (Test-Path -LiteralPath 'wrangler.reader.jsonc') {
    $wrangler = 'node_modules/wrangler/bin/wrangler.js'
    $config = Get-Content -Raw wrangler.reader.jsonc | ConvertFrom-Json
    if ($config.name -ne 'ielts-vocab-sync') { throw 'Unexpected Cloudflare account site' }
    $raw = node $wrangler r2 bucket info ielts-vocab-sync --config wrangler.reader.jsonc --json
    if ($LASTEXITCODE) {throw 'R2 usage unavailable'}
    $size = ($raw | ConvertFrom-Json).bucket_size
    if ($size -notmatch '^([0-9.]+)\s*(B|kB|MB|GB|TB)$') { throw 'Unknown R2 unit' }
    $mb = Convert-UsageNumber ([double]$Matches[1] * @{ B=0.000001; kB=0.001; MB=1; GB=1000; TB=1000000 }[$Matches[2]])
    $sql = "INSERT INTO studio_usage VALUES ('对象存储 MB',$mb,0,$stamp),('数据库 MB',0,500,$stamp) ON CONFLICT(metric) DO UPDATE SET used=excluded.used,updated=excluded.updated;"
    node $wrangler d1 execute ielts-vocab-sync --config wrangler.reader.jsonc --remote --command $sql --json
} else {
    if (!$CloudBaseCli -or !$EnvironmentId) { throw 'Pass -CloudBaseCli and -EnvironmentId' }
    $raw = (node $CloudBaseCli env usage -e $EnvironmentId --json --yes) -join [Environment]::NewLine
    if ($LASTEXITCODE -or !$raw.Contains('{')) {throw 'CloudBase usage unavailable'}
    $items = ($raw.Substring($raw.IndexOf('{')) | ConvertFrom-Json).data.Usages
    if (!$items.Count -or ($items | Where-Object { $_.EnvId -ne $EnvironmentId })) {throw 'Usage environment mismatch'}
    $credits = Convert-UsageNumber (($items | Measure-Object -Property CreditsValue -Sum).Sum)
    $traffic = $items.MetricUsageDetail | Where-Object { $_.MetricName -eq 'Flux' -and $_.ResourceType -eq 'HOSTING' -and $_.Unit -eq 'Byte' }
    if (!$traffic) {throw 'Hosting traffic unavailable'}
    $gb = Convert-UsageNumber (($traffic | Measure-Object -Property ReportValue -Sum).Sum / 1000000000)
    $sql = "insert into public.studio_usage values ('资源点',$credits,0,$stamp),('流量 GB',$gb,0,$stamp) on conflict(metric) do update set used=excluded.used,updated=excluded.updated;"
    node $CloudBaseCli db execute -e $EnvironmentId --sql $sql --json
}
if ($LASTEXITCODE) {throw 'Usage snapshot failed'}
