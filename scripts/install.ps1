# Installs Paseo++ into a Paseo daemon on Windows: the plugins in .\plugins, then the community plugins from the Paseo registry.
#
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1                     everything, into the local daemon
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Own                only the plugins in .\plugins
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Community          only the community plugins
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Skip workbench,gpu-board
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -PaseoHost <host:port or pairing URL>
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -PaseoHome <daemon home folder>
#
# Uses `paseo` from PATH, or else the CLI bundled with the Paseo desktop app.
param([switch]$Own, [switch]$Community, [string[]]$Skip = @(), [string]$PaseoHost = '', [string]$PaseoHome = '')
# -File passes "a,b" as one string, so split it here.
$Skip = @($Skip | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$PaseoArgs = @()
if ($PaseoHost) { $PaseoArgs += @('--host', $PaseoHost) }
if ($PaseoHome) { $PaseoArgs += @('--home', $PaseoHome) }
$ErrorActionPreference = 'Continue'
$Root = Split-Path $PSScriptRoot -Parent
$OwnPlugins = @('workspace-zones', 'quick-ux', 'session-titles', 'remote-files', 'whale-pet-bridge', 'liang-dsh-theme', 'ferry', 'gpu-board', 'workbench')
$CommunityPlugins = @('roundreddot/better-paseo', 'moyf/sidechat', 'neunzig-zehn/annotations', 'nkwib/doc-viewer', 'a31521424/ccusage-stats', 'jgreys/accounts', 'gpambrozio/skills', 'git:https://github.com/hoeunsu3/paseo-math.git')
$doOwn = -not $Community; $doComm = -not $Own

function Invoke-Paseo {
  $cmd = Get-Command paseo -ErrorAction SilentlyContinue
  if ($cmd) { & $cmd.Source @args 2>&1; return }
  $dir = Join-Path $env:LOCALAPPDATA 'Programs\Paseo'
  $exe = Join-Path $dir 'Paseo.exe'
  if (-not (Test-Path $exe)) { throw 'Paseo not found: install the Paseo desktop app, or put the paseo CLI on PATH' }
  $runner = Join-Path $dir 'resources\app.asar.unpacked\dist\daemon\node-entrypoint-runner.js'
  $cli = Join-Path $dir 'resources\app.asar\node_modules\@getpaseo\cli\dist\index.js'
  $old = $env:ELECTRON_RUN_AS_NODE
  $env:ELECTRON_RUN_AS_NODE = '1'
  try { & $exe --disable-warning=DEP0040 $runner node-script $cli @args 2>&1 } finally { $env:ELECTRON_RUN_AS_NODE = $old }
}

$failed = @()
function Install-One([string]$label, [string]$src) {
  if ($Skip -contains $label) { Write-Host "skip  $label"; return }
  $out = Invoke-Paseo plugin install $src @PaseoArgs | Out-String
  if ($LASTEXITCODE -eq 0) { Write-Host "ok    $label" }
  else { Write-Host "FAIL  ${label}: $(($out.Trim() -split "`n")[-1])"; $script:failed += $label }
}

if ($doOwn) { foreach ($p in $OwnPlugins) { Install-One $p (Join-Path $Root "plugins\$p") } }
if ($doComm) { foreach ($c in $CommunityPlugins) { Install-One (($c -split '/')[-1] -replace '\.git$', '') $c } }
Write-Host ''
Invoke-Paseo plugin ls @PaseoArgs | Out-Host
if ($failed.Count -gt 0) { Write-Host ''; Write-Host "failed: $($failed -join ', ')"; exit 1 }
