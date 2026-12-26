# Serves the app on localhost using only what Windows already has.
$page = Join-Path $PSScriptRoot 'public/index.html'
$google = if ($env:SHEETS_BASE) { $env:SHEETS_BASE } else { 'https://docs.google.com' }
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$listener = $null
foreach ($port in 3000..3010) {
  $try = New-Object System.Net.HttpListener
  $try.Prefixes.Add("http://localhost:$port/")
  try { $try.Start(); $listener = $try; break } catch { }
}
if (-not $listener) {
  Write-Host 'Could not start on localhost. Ports 3000 to 3010 are blocked or in use.'
  return
}
$url = "http://localhost:$port/"
Write-Host "Invoice generator is running at $url"
Write-Host 'Keep this window open while you use it. Close it to stop.'
if (-not $env:NO_BROWSER) { Start-Process $url }
while ($listener.IsListening) {
  $c = $listener.GetContext()
  try {
    if ($c.Request.Url.AbsolutePath -in '/', '/index.html') {
      $bytes = [System.IO.File]::ReadAllBytes($page)
      $c.Response.ContentType = 'text/html; charset=utf-8'
      $c.Response.ContentLength64 = $bytes.Length
      $c.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } elseif ($c.Request.Url.AbsolutePath -eq '/api/sheet') {
      $id = $c.Request.QueryString['id']
      $c.Response.Headers.Add('Cache-Control', 'no-store')
      if ($id -notmatch '^[A-Za-z0-9_-]{20,}$') { $c.Response.StatusCode = 400 }
      else {
        try {
          $web = New-Object System.Net.WebClient
          $bytes = $web.DownloadData("$google/spreadsheets/d/$id/export?format=xlsx")
          # A private sheet comes back as Google's sign-in page instead of a workbook.
          if ($bytes.Length -gt 2 -and $bytes[0] -eq 0x50 -and $bytes[1] -eq 0x4B) {
            $c.Response.ContentType = 'application/octet-stream'
            $c.Response.ContentLength64 = $bytes.Length
            $c.Response.OutputStream.Write($bytes, 0, $bytes.Length)
          } else { $c.Response.StatusCode = 403 }
        } catch {
          $e = $_.Exception
          while ($e -and -not ($e -is [System.Net.WebException])) { $e = $e.InnerException }
          $code = if ($e -and $e.Response) { [int]$e.Response.StatusCode } else { 0 }
          $c.Response.StatusCode = if ($code -in 401, 403) { 403 } else { 502 }
        }
      }
    } else { $c.Response.StatusCode = 404 }
    $c.Response.Close()
  } catch { }
}
