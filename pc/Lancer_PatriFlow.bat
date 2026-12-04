@echo off
chcp 65001 >nul
title PatriFlow v9.0.2 — Serveur Local 3D
echo ============================================================
echo   PatriFlow v9.0.2 — Lancement local avec modeles 3D Kenney
echo ============================================================
echo.
set "PORT=8765"
set "URL=http://localhost:%PORT%/index.html"
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Python detecte — Demarrage sur %URL%
  echo Fermez cette fenetre lorsque vous avez termine avec PatriFlow.
  start "" "%URL%"
  python -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Lanceur Python ^(py^) detecte — Demarrage sur %URL%
  echo Fermez cette fenetre lorsque vous avez termine avec PatriFlow.
  start "" "%URL%"
  py -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Node.js detecte — Demarrage sur %URL%
  start "" "%URL%"
  npx --yes http-server -a 127.0.0.1 -p %PORT% -c-1
  goto :eof
)

echo [INFO] Demarrage du serveur local integre Windows ^(PowerShell^)...
echo Fermez cette fenetre lorsque vous avez termine avec PatriFlow.
start "" "%URL%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path; " ^
  "$listener = New-Object System.Net.HttpListener; " ^
  "$listener.Prefixes.Add('http://127.0.0.1:%PORT%/'); " ^
  "$listener.Start(); " ^
  "Write-Host '[OK] PatriFlow pret sur %URL%'; " ^
  "$mime = @{'.html'='text/html; charset=utf-8';'.js'='application/javascript; charset=utf-8';'.css'='text/css; charset=utf-8';'.json'='application/json; charset=utf-8';'.png'='image/png';'.svg'='image/svg+xml';'.glb'='model/gltf-binary';'.txt'='text/plain; charset=utf-8'}; " ^
  "try { while ($listener.IsListening) { " ^
  "  $ctx = $listener.GetContext(); " ^
  "  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/')); " ^
  "  if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }; " ^
  "  $full = Join-Path $root $rel; " ^
  "  if (Test-Path $full -PathType Leaf) { " ^
  "    $ext = [IO.Path]::GetExtension($full).ToLower(); " ^
  "    $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }; " ^
  "    $bytes = [IO.File]::ReadAllBytes($full); " ^
  "    $ctx.Response.ContentLength64 = $bytes.Length; " ^
  "    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); " ^
  "  } else { $ctx.Response.StatusCode = 404 }; " ^
  "  $ctx.Response.Close(); " ^
  "} } finally { $listener.Stop() }"
