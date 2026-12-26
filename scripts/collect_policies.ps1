# Read public Chinese government documents. No credentials, writes or publishing.
# Without -Url this rechecks the curated policy index. Requires PowerShell 7.
#Requires -Version 7.0
[CmdletBinding()]
param([string[]] $Url)

$ErrorActionPreference = 'Stop'
$index = Get-Content -LiteralPath "$PSScriptRoot/../assets/data/policies.json" -Raw -Encoding utf8 | ConvertFrom-Json
if (!$Url) { $Url = $index.policies.url }
$seen = @{}
foreach ($link in $Url) {
    if ($seen.ContainsKey($link)) { continue }
    $seen[$link] = $true
    if ($link -cnotmatch '^https://(?:[a-z0-9-]+\.)+gov\.cn/[\w./%?=&-]+$') {
        throw "Expected a public HTTPS government document: $link"
    }
    $record = $index.policies | Where-Object url -CEQ $link | Select-Object -First 1
    $result = [ordered]@{id=$record.id; url=$link; status='review'; pageTitle=''; reference=''; matches=@(); error=''}
    try {
        $response = Invoke-WebRequest -Uri $link -MaximumRedirection 0 -TimeoutSec 20 -UseBasicParsing
        $bytes = $response.RawContentStream.ToArray()
        if ([Text.Encoding]::ASCII.GetString($bytes,0,[Math]::Min(5,$bytes.Length)) -eq '%PDF-') {
            $result.status = 'pdf'
        } else {
            # Some archived pages declare GBK but actually send valid UTF-8.
            try {
                $source = [Text.UTF8Encoding]::new($false,$true).GetString($bytes)
            } catch [Text.DecoderFallbackException] {
                $source = [Text.Encoding]::GetEncoding(54936).GetString($bytes)
            }
            if ($source -match '(?is)<title[^>]*>(.*?)</title>') {
                $result.pageTitle = [Net.WebUtility]::HtmlDecode($Matches[1]).Trim()
            }
            $plain = $source -replace '(?is)<(script|style)\b[^>]*>.*?</\1>', '' -replace '(?s)<[^>]*>', ''
            $plain = [Net.WebUtility]::HtmlDecode($plain) -replace '\s',''
            if ($plain -match '[\u4e00-\u9fff]{1,8}[〔﹝\[]20\d\d[〕﹞\]]\d+号') {
                $result.reference = $Matches[0]
            }
            $result.matches = @([regex]::Matches($plain,'反电信网络诈骗|电信网络诈骗|电信网络新型违法犯罪|通讯信息诈骗|电信诈骗|反诈|涉诈|帮信|诈骗电话|诈骗短信|断卡|诈骗') |
                ForEach-Object Value | Sort-Object -Unique)
            # A successful HTTP response alone does not identify a policy.
            $normalized = $plain -replace '\p{P}',''
            if ($record -and $normalized.Contains(($record.title -replace '[\p{P}\s]',''))) {
                $result.status = 'title-match'
            }
        }
    } catch {
        $result.status = 'unavailable'
        $result.error = $_.Exception.Message
    }
    [pscustomobject]$result
    Start-Sleep -Milliseconds 600
}
