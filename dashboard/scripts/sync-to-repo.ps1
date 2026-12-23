param(
  [string]$CommitMessage = "chore(dashboard): auto-sync updates"
)

$ErrorActionPreference = "Stop"
$WorkspaceRoot = Split-Path -Parent $PSScriptRoot
$RepoDir = Join-Path $WorkspaceRoot ".repo-sync"
$RepoUrl = "https://github.com/arjunhellburn-dev/friday.git"

if (-not (Test-Path (Join-Path $RepoDir ".git"))) {
  Write-Host "[AutoSync] Cloning $RepoUrl into .repo-sync..."
  git clone $RepoUrl $RepoDir
  git -C $RepoDir config user.name "arjunhellburn-dev"
  git -C $RepoDir config user.email "arjunhellburn-dev@users.noreply.github.com"
} else {
  git -C $RepoDir pull --rebase origin main | Out-Null
}

$TargetDashboard = Join-Path $RepoDir "dashboard"
robocopy $WorkspaceRoot $TargetDashboard /MIR /XD node_modules dist .git .repo-sync /XF .env .env.local *.log *.tsbuildinfo | Out-Null
if ($LASTEXITCODE -ge 8) {
  throw "Robocopy failed with exit code $LASTEXITCODE"
}
$global:LASTEXITCODE = 0

git -C $RepoDir add dashboard
$status = git -C $RepoDir status --porcelain dashboard

if ([string]::IsNullOrWhiteSpace($status)) {
  Write-Host "[AutoSync] No changes to push."
  exit 0
}

Write-Host "[AutoSync] Pushing updated dashboard/ to origin main..."
git -C $RepoDir commit -m $CommitMessage
git -C $RepoDir push origin main
Write-Host "[AutoSync] Pushed successfully at $(Get-Date -Format 'HH:mm:ss')."
