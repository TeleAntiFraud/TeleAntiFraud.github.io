#Requires -Version 7.2
# Check the report catalogue or inspect new source URLs. Never write to the live index.
[CmdletBinding()]
param([string[]] $Url)

$ErrorActionPreference = 'Stop'
$reports = (Get-Content "$PSScriptRoot/../assets/data/reports.json" -Raw -Encoding utf8 | ConvertFrom-Json).reports
if (!$Url) { $Url = $reports.url }
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($link in $Url) {
    if (!$seen.Add($link)) { continue }
    if ($link -cnotmatch '^https://(?:(?:[a-z0-9-]+\.)+gov\.(?:cn|mo|hk)|www\.caict\.ac\.cn|weishi\.360\.cn)/[\w./%?=&-]+$') {
        throw "Unexpected report URL: $link"
    }
    # A single legislative bulletin can contain several independent reports.
    $rows = @($reports | Where-Object url -CEQ $link)
    $result = [ordered]@{ids=$rows.id -join ', '; url=$link; status='review'; pageTitle=''; sha256=''; matches=@(); error=''}
    try {
        $res = Invoke-WebRequest -UseBasicParsing -Uri $link -MaximumRedirection 0 -TimeoutSec 25
        $bytes = $res.RawContentStream.ToArray()
        if ([Text.Encoding]::ASCII.GetString($bytes,0,[Math]::Min(5,$bytes.Length)) -eq '%PDF-') {
            $result.sha256 = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
            if ($rows.Count -and !($rows | Where-Object { $_.sha256 -cne $result.sha256 })) {
                $result.status = 'pdf-match'
            }
        } else {
            try {
                $source = [Text.UTF8Encoding]::new($false,$true).GetString($bytes)
            } catch [Text.DecoderFallbackException] {
                $source = [Text.Encoding]::GetEncoding(54936).GetString($bytes)
            }
            if ($source -match '(?is)<title[^>]*>(.*?)</title>') {
                $result.pageTitle = [Net.WebUtility]::HtmlDecode($Matches[1]).Trim()
            }
            $plain = $source -replace '(?is)<(script|style|head)\b[^>]*>.*?</\1>', '' -replace '(?s)<[^>]*>', ''
            $plain = [Net.WebUtility]::HtmlDecode($plain) -replace '\s',''
            $hits = [regex]::Matches($plain,'电信网络诈骗|网络诈骗|电诈|帮信|追赃挽损|反诈|诈骗|詐騙|騙案|骗案')
            $result.matches = @($hits | ForEach-Object Value | Sort-Object -Unique)
            $row = $rows[0]
            if ($row -and $row.format -eq 'html' -and $hits.Count -ge 3 -and $plain.Length -ge 700) {
                $needle = if ($row.focus) { $row.focus } else { $row.title }
                if (($plain -replace '\p{P}','').Contains(($needle -replace '[\p{P}\s]',''))) {
                    $result.status = 'text-match'
                }
            }
        }
    } catch {
        $result.status = 'unavailable'
        $result.error = $_.Exception.Message
    }
    [pscustomobject]$result
    Start-Sleep -Milliseconds 600
}
