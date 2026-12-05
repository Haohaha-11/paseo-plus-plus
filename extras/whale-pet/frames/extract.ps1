# Turns the dsh-whale-girl-pet clips (https://github.com/yanzwzz/dsh-whale-girl-pet, MIT) into PNG frames and Animations.zip.
# Usage: powershell -ExecutionPolicy Bypass -File extract.ps1 -Src <dsh-whale-girl-pet folder> [-Out <frames folder>] [-FFmpeg <ffmpeg.exe>]
param([Parameter(Mandatory=$true)][string]$Src, [string]$Out = (Join-Path $PSScriptRoot 'build/frames'), [string]$FFmpeg = '')
$ErrorActionPreference='Stop'
$ff = if ($FFmpeg) { $FFmpeg } else { (Get-Command ffmpeg -ErrorAction Stop).Source }
if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
[void][IO.Directory]::CreateDirectory($Out)
$lines = [IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'clips.tsv'), [Text.Encoding]::UTF8)
$manifest = @()
$size = 360
$fps = 10
foreach ($l in $lines) {
  if (-not $l.Trim()) { continue }
  $k,$name,$cat = $l.Split("`t")
  $t = Join-Path $Out $k; [void][IO.Directory]::CreateDirectory($t)
  $s = Join-Path $Src ("assets/thumb/$name.webm")
  $vf = "fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,unsharp=3:3:0.35:3:3:0.0,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black@0"
  & $ff -v error -c:v libvpx-vp9 -i $s -an -vf $vf -compression_level 9 -frames:v 100 (Join-Path $t 'frame-%03d.png')
  if ($LASTEXITCODE -ne 0) { throw "decode $s" }
  $n = (Get-ChildItem $t -Filter *.png).Count
  $manifest += "$k`t$cat`t$n"
}
foreach ($side in 'left','right') {
  $t = Join-Path $Out "peek-$side"; [void][IO.Directory]::CreateDirectory($t)
  $vf = if ($side -eq 'left') {
    "scale=-1:254:flags=lanczos,format=rgba,unsharp=3:3:0.35:3:3:0.0,pad=${size}:${size}:0:53:color=black@0"
  } else {
    "scale=-1:254:flags=lanczos,format=rgba,unsharp=3:3:0.35:3:3:0.0,pad=${size}:${size}:0:53:color=black@0,hflip"
  }
  & $ff -v error -i (Join-Path $Src 'assets/thumb/peek-edge.png') -vf $vf -compression_level 9 -frames:v 1 (Join-Path $t 'frame-001.png')
  $manifest += "peek-$side`tspecial`t1"
}
[IO.File]::WriteAllLines((Join-Path $Out 'manifest.tsv'), $manifest, (New-Object Text.UTF8Encoding $false))
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = Join-Path (Split-Path $Out) 'Animations.zip'
if (Test-Path $zip) { Remove-Item $zip }
[IO.Compression.ZipFile]::CreateFromDirectory($Out, $zip, [IO.Compression.CompressionLevel]::NoCompression, $false)
Get-Item $zip | Select-Object FullName,Length
