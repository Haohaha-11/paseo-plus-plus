# Builds Paseo Whale Pet.exe with the .NET Framework compiler that ships with Windows and installs it to %LOCALAPPDATA%\Programs\PaseoWhalePet.
# Usage: powershell -ExecutionPolicy Bypass -File build.ps1 -DshPet <dsh-whale-girl-pet folder> [-Animations <Animations.zip>]
param([Parameter(Mandatory=$true)][string]$DshPet, [string]$Animations = (Join-Path $PSScriptRoot '../frames/build/Animations.zip'))
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$out = Join-Path $root 'Paseo Whale Pet.exe'
& (Join-Path $framework 'csc.exe') /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 '/r:System.Drawing.dll' '/r:System.Windows.Forms.dll' '/r:System.Web.Extensions.dll' ("/r:" + (Join-Path $framework 'System.IO.Compression.dll')) ("/out:$out") (Join-Path $root 'Pet.cs') (Join-Path $root 'PetWindow.cs')
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
$dest = Join-Path $env:LOCALAPPDATA 'Programs/PaseoWhalePet'
Get-Process -Name 'Paseo Whale Pet' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
[void][IO.Directory]::CreateDirectory($dest)
Copy-Item $out $dest -Force
$zipDest = Join-Path $dest 'Animations.zip'
$zipSrc = $Animations
if (-not (Test-Path $zipDest) -or (Get-Item $zipDest).Length -ne (Get-Item $zipSrc).Length) { Copy-Item $zipSrc $dest -Force }
Copy-Item (Join-Path $DshPet 'LICENSE') (Join-Path $dest 'Whale-Pet-LICENSE.txt') -Force
& (Join-Path $dest 'Paseo Whale Pet.exe') --check (Join-Path $dest 'startup-check.txt')
Start-Sleep -Seconds 1
Get-Content (Join-Path $dest 'startup-check.txt') -Tail 4
