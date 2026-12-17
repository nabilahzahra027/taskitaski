param(
  [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $RootDir 'data'
$StateFile = Join-Path $DataDir 'state.json'

if (-not (Test-Path $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir | Out-Null
}

$script:Version = 0
$script:SharedJson = $null

if (Test-Path $StateFile) {
  try {
    $savedRaw = [System.IO.File]::ReadAllText($StateFile, [System.Text.Encoding]::UTF8)
    $savedObj = $savedRaw | ConvertFrom-Json
    if ($savedObj.version) { $script:Version = [int]$savedObj.version }
    if ($savedObj.shared) { $script:SharedJson = ($savedObj.shared | ConvertTo-Json -Depth 20 -Compress) }
  } catch {
    $script:Version = 0
    $script:SharedJson = $null
  }
}

function Get-LanUrls([int]$P) {
  $urls = @()
  try {
    $ips = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
      Where-Object {
        $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
        -not [System.Net.IPAddress]::IsLoopback($_) -and
        $_.IPAddressToString -notlike '169.254.*'
      }
    foreach ($ip in $ips) {
      $urls += "http://$($ip.IPAddressToString):$P"
    }
  } catch {}
  return $urls
}

function Get-MimeType([string]$Ext) {
  switch ($Ext.ToLowerInvariant()) {
    '.html' { return 'text/html; charset=utf-8' }
    '.css'  { return 'text/css; charset=utf-8' }
    '.js'   { return 'application/javascript; charset=utf-8' }
    '.svg'  { return 'image/svg+xml; charset=utf-8' }
    '.json' { return 'application/json; charset=utf-8' }
    '.png'  { return 'image/png' }
    '.ico'  { return 'image/x-icon' }
    default { return 'application/octet-stream' }
  }
}

function Send-HttpResponse($Stream, [int]$StatusCode, [string]$StatusText, [string]$ContentType, [byte[]]$BodyBytes) {
  $headerStr = "HTTP/1.1 $StatusCode $StatusText`r`n" +
               "Content-Type: $ContentType`r`n" +
               "Content-Length: $($BodyBytes.Length)`r`n" +
               "Cache-Control: no-store`r`n" +
               "Connection: close`r`n`r`n"
  $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headerStr)
  $Stream.Write($headerBytes, 0, $headerBytes.Length)
  if ($BodyBytes.Length -gt 0) {
    $Stream.Write($BodyBytes, 0, $BodyBytes.Length)
  }
  $Stream.Flush()
}

function Send-JsonResponse($Stream, [int]$StatusCode, [string]$JsonText) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($JsonText)
  Send-HttpResponse $Stream $StatusCode 'OK' 'application/json; charset=utf-8' $bytes
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
$listener.Start()

$lanUrls = @(Get-LanUrls $Port)
Write-Host ""
Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "  TaskiTaski Server Sinkronisasi 2 Arah Aktif" -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "  Buka di Laptop : http://localhost:$Port" -ForegroundColor Green
if ($lanUrls.Count -gt 0) {
  foreach ($u in $lanUrls) {
    Write-Host "  Buka di HP     : $u" -ForegroundColor Yellow
  }
} else {
  Write-Host "  Pastikan Wi-Fi aktif untuk melihat alamat HP." -ForegroundColor DarkYellow
}
Write-Host "  Tekan Ctrl+C untuk menghentikan server." -ForegroundColor Gray
Write-Host ""

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 5000
      $client.SendTimeout = 5000
      $stream = $client.GetStream()

      $ms = New-Object System.IO.MemoryStream
      $buf = New-Object byte[] 4096
      $headerEndIndex = -1

      while ($true) {
        $read = $stream.Read($buf, 0, $buf.Length)
        if ($read -le 0) { break }
        $ms.Write($buf, 0, $read)
        $rawStr = [System.Text.Encoding]::ASCII.GetString($ms.ToArray())
        $idx = $rawStr.IndexOf("`r`n`r`n")
        if ($idx -ge 0) {
          $headerEndIndex = $idx + 4
          break
        }
        if ($ms.Length -gt 65536) { break }
      }

      if ($headerEndIndex -lt 0) {
        $client.Close()
        continue
      }

      $allBytes = $ms.ToArray()
      $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEndIndex)
      $lines = $headerText -split "`r`n"
      $reqParts = $lines[0] -split ' '
      if ($reqParts.Length -lt 2) {
        $client.Close()
        continue
      }

      $method = $reqParts[0].ToUpperInvariant()
      $rawTarget = $reqParts[1]
      $targetParts = $rawTarget.Split([char[]]@('?'), 2)
      $pathOnly = $targetParts[0]
      $queryString = if ($targetParts.Length -gt 1) { $targetParts[1] } else { '' }

      $contentLength = 0
      foreach ($line in $lines) {
        if ($line -match '^Content-Length:\s*(\d+)$') {
          $contentLength = [int]$Matches[1]
        }
      }

      $alreadyBodyLen = $allBytes.Length - $headerEndIndex
      while ($alreadyBodyLen -lt $contentLength) {
        $read = $stream.Read($buf, 0, $buf.Length)
        if ($read -le 0) { break }
        $ms.Write($buf, 0, $read)
        $alreadyBodyLen += $read
      }

      $finalBytes = $ms.ToArray()
      $bodyText = ''
      if ($contentLength -gt 0 -and $finalBytes.Length -ge ($headerEndIndex + $contentLength)) {
        $bodyText = [System.Text.Encoding]::UTF8.GetString($finalBytes, $headerEndIndex, $contentLength)
      }

      if ($pathOnly -eq '/api/info' -and $method -eq 'GET') {
        $urlsNow = @(Get-LanUrls $Port)
        $primary = if ($urlsNow.Count -gt 0) { $urlsNow[0] } else { "http://localhost:$Port" }
        $infoJson = @{ primaryUrl = $primary; lanUrls = $urlsNow } | ConvertTo-Json -Compress
        Send-JsonResponse $stream 200 $infoJson
      }
      elseif ($pathOnly -eq '/api/state' -and $method -eq 'GET') {
        $since = -1
        if ($queryString -match 'since=(\d+)') {
          $since = [int]$Matches[1]
        }
        if ($since -ge 0 -and $since -eq $script:Version) {
          Send-JsonResponse $stream 200 "{`"version`":$($script:Version),`"changed`":false}"
        } elseif ($null -ne $script:SharedJson) {
          Send-JsonResponse $stream 200 "{`"version`":$($script:Version),`"changed`":true,`"shared`":$($script:SharedJson)}"
        } else {
          Send-JsonResponse $stream 200 "{`"version`":$($script:Version),`"changed`":false,`"shared`":null}"
        }
      }
      elseif ($pathOnly -eq '/api/state' -and $method -eq 'POST') {
        $parsed = $bodyText | ConvertFrom-Json
        if ($null -ne $parsed -and $null -ne $parsed.shared) {
          $script:Version += 1
          $script:SharedJson = ($parsed.shared | ConvertTo-Json -Depth 20 -Compress)
          $persistText = "{`"version`":$($script:Version),`"shared`":$($script:SharedJson)}"
          [System.IO.File]::WriteAllText($StateFile, $persistText, [System.Text.Encoding]::UTF8)
          Send-JsonResponse $stream 200 "{`"ok`":true,`"version`":$($script:Version)}"
        } else {
          Send-JsonResponse $stream 400 '{"ok":false,"error":"Invalid payload"}'
        }
      }
      else {
        $rel = if ($pathOnly -eq '/') { 'index.html' } else { $pathOnly.TrimStart('/').Replace('/', '\') }
        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $RootDir $rel))
        if ($fullPath.StartsWith($RootDir, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path $fullPath -PathType Leaf)) {
          $ext = [System.IO.Path]::GetExtension($fullPath)
          $mime = Get-MimeType $ext
          $fileBytes = [System.IO.File]::ReadAllBytes($fullPath)
          Send-HttpResponse $stream 200 'OK' $mime $fileBytes
        } else {
          $notFound = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
          Send-HttpResponse $stream 404 'Not Found' 'text/plain; charset=utf-8' $notFound
        }
      }
    } catch {
      # Abaikan error koneksi klien tunggal agar server tetap berjalan
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
