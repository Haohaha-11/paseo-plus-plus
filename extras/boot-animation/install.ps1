# 编译并安装到非系统盘（默认 E:\AIBootAnimations\PaseoBootAnimation），设置开机自启
param([string]$Dir, [switch]$NoLaunch)
$ErrorActionPreference = 'Stop'
$name = 'PaseoBootAnimation'
function Test-Writable([string]$p) {
  try { New-Item -ItemType Directory -Force -Path $p | Out-Null; $f = Join-Path $p ('.w' + [guid]::NewGuid().ToString('N')); [IO.File]::WriteAllText($f, ''); Remove-Item $f -Force; return $true } catch { return $false }
}
if (-not $Dir) {
  $disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction SilentlyContinue | Where-Object { $_.DeviceID -ne $env:SystemDrive -and $_.FreeSpace -gt 1GB } | Sort-Object FreeSpace -Descending)
  foreach ($d in $disks) { $p = "$($d.DeviceID)\AIBootAnimations"; if (Test-Writable $p) { $Dir = $p; break } }
  if (-not $Dir) { $Dir = "$env:LOCALAPPDATA\Programs" }
}
if (-not (Test-Writable $Dir)) { throw "装不进 $Dir（没有写入权限）" }
$dest = Join-Path $Dir $name
Get-Process $name -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process $name -ErrorAction SilentlyContinue | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
New-Item -ItemType Directory -Force -Path $dest | Out-Null
if (-not (Test-Path "$PSScriptRoot\assets\claude\intro.mp4")) { & "$PSScriptRoot\fetch-assets.ps1" }
& "$PSScriptRoot\build.ps1" -Out $dest
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if (-not (Test-Path $run)) { New-Item -Path $run -Force | Out-Null }
Set-ItemProperty -Path $run -Name $name -Value "`"$dest\$name.exe`""
if (-not $NoLaunch) {
  Start-Process "$dest\$name.exe" -ArgumentList '--settings'
}
Write-Host "✨ 装好了！装在 $dest"
