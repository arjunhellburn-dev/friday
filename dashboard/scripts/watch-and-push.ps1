$WorkspaceRoot = Split-Path -Parent $PSScriptRoot
$SyncScript = Join-Path $PSScriptRoot "sync-to-repo.ps1"

Write-Host "[AutoSync] Watching $WorkspaceRoot for changes (5s debounce)..."
& powershell -ExecutionPolicy Bypass -File $SyncScript -CommitMessage "chore(dashboard): initial auto-sync check"

$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $WorkspaceRoot
$watcher.IncludeSubdirectories = $true
$watcher.EnableRaisingEvents = $true

$script:pending = $false
$script:lastChange = Get-Date

$onChange = {
  param($sender, $e)
  $p = $e.FullPath
  if ($p -match '\\(node_modules|dist|\.git|\.repo-sync)\\' -or $p -match '\\\.env(\.local)?$' -or $p -match '\.log$') {
    return
  }
  $script:pending = $true
  $script:lastChange = Get-Date
}

$created = Register-ObjectEvent $watcher Created -Action $onChange
$changed = Register-ObjectEvent $watcher Changed -Action $onChange
$deleted = Register-ObjectEvent $watcher Deleted -Action $onChange
$renamed = Register-ObjectEvent $watcher Renamed -Action $onChange

try {
  while ($true) {
    Start-Sleep -Seconds 2
    if ($script:pending -and ((Get-Date) - $script:lastChange).TotalSeconds -ge 5) {
      $script:pending = $false
      try {
        & powershell -ExecutionPolicy Bypass -File $SyncScript
      } catch {
        Write-Host "[AutoSync] Sync error: $_" -ForegroundColor Red
      }
    }
  }
} finally {
  Unregister-Event -SourceIdentifier $created.Name
  Unregister-Event -SourceIdentifier $changed.Name
  Unregister-Event -SourceIdentifier $deleted.Name
  Unregister-Event -SourceIdentifier $renamed.Name
  $watcher.Dispose()
}
