param(
  [switch]$Check,
  [switch]$SameWindow,
  [switch]$NoBrowser
)

$repoDir = $PSScriptRoot

if ($repoDir.StartsWith('Microsoft.PowerShell.Core\FileSystem::')) {
  $repoDir = $repoDir.Substring(38)
}

if ($repoDir.StartsWith('\\?\')) {
  $repoDir = $repoDir.Substring(4)
}

$scriptPath = Join-Path $repoDir 'start-dev.mjs'
if (-not (Test-Path -LiteralPath $scriptPath)) {
  throw "Could not find start-dev.mjs in $repoDir"
}

$arguments = @($scriptPath)

if ($Check) {
  $arguments += '--check'
}

if ($SameWindow) {
  $arguments += '--same-window'
}

if ($NoBrowser) {
  $arguments += '--no-browser'
}

$process = Start-Process `
  -FilePath 'node.exe' `
  -ArgumentList $arguments `
  -WorkingDirectory $repoDir `
  -NoNewWindow `
  -Wait `
  -PassThru

exit $process.ExitCode
