# Downloads the Claude / Codex / Gemini boot animations from wynneceles/ai-boot-animations into .\assets (about 180 MB).
# The videos are licensed by their author (see each ASSETS-LICENSE.md); they are not stored in this repository.
# Usage: powershell -ExecutionPolicy Bypass -File fetch-assets.ps1 [-Out <folder>] [-Ref <branch or commit>]
param([string]$Out = (Join-Path $PSScriptRoot 'assets'), [string]$Ref = 'main')
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$base = "https://raw.githubusercontent.com/wynneceles/ai-boot-animations/$Ref"
function Get-File([string]$path, [string]$dest) {
  Write-Host "  $path"
  Invoke-WebRequest -Uri "$base/$path" -OutFile $dest -UseBasicParsing
}
foreach ($t in 'claude', 'codex', 'antigravity') {
  $d = Join-Path $Out $t
  New-Item -ItemType Directory -Force -Path $d | Out-Null
  Get-File "$t/assets/intro.mp4" (Join-Path $d 'intro.mp4')
  Get-File "$t/assets/loop.mp4" (Join-Path $d 'loop.mp4')
  Get-File "$t/assets/LICENSE.md" (Join-Path $d 'ASSETS-LICENSE.md')
}
Get-File 'claude/windows/assets/LibreBodoni-Italic.ttf' (Join-Path $Out 'LibreBodoni-Italic.ttf')
Get-File 'claude/windows/assets/LibreBodoni-OFL.txt' (Join-Path $Out 'LibreBodoni-OFL.txt')
# Optional: loop-x2.mp4 (the loop played twice) lets the player hand over between loops without a visible seam.
$ff = Get-Command ffmpeg -ErrorAction SilentlyContinue
if ($ff) {
  foreach ($t in 'claude', 'codex', 'antigravity') {
    $d = Join-Path $Out $t
    & $ff.Source -v error -y -stream_loop 1 -i (Join-Path $d 'loop.mp4') -c copy (Join-Path $d 'loop-x2.mp4')
  }
}
Write-Host "assets ready: $Out"
