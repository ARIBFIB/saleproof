# push.ps1 - git add . , commit (message = changed file names + date and time), push.
# Run from the Code2 folder:   .\push.ps1
# Optional: your own text in front of the message:   .\push.ps1 -Note "page access"

param([string]$Note = "")

$ErrorActionPreference = "Continue"

$top = (& git rev-parse --show-toplevel 2>$null)
if (-not $top) { Write-Host "This is not a git folder. Open PowerShell in Code2."; exit 1 }
Set-Location $top

$branch = (& git rev-parse --abbrev-ref HEAD).Trim()

& git add .

$changes = @(& git diff --cached --name-status)
if ($changes.Count -eq 0) { Write-Host "Nothing to commit. Everything is already pushed."; exit 0 }

# Short names for the first line, full list in the body.
$names = @(& git diff --cached --name-only | ForEach-Object { Split-Path $_ -Leaf })
$show = $names | Select-Object -First 5
$subject = ($show -join ", ")
if ($names.Count -gt 5) { $subject += " +" + ($names.Count - 5) + " more" }

$when = Get-Date -Format "yyyy-MM-dd HH:mm"
$title = $subject + " (" + $when + ")"
if ($Note) { $title = $Note + ": " + $title }

Write-Host "Commit: $title"
$changes | ForEach-Object { Write-Host "  $_" }

& git commit -m $title -m ($changes -join "`n")
if ($LASTEXITCODE -ne 0) { Write-Host "Commit failed."; exit 1 }

& git push origin $branch
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Push failed. If origin has newer commits run:  git pull --rebase   then  .\push.ps1"
  exit 1
}

Write-Host ""
Write-Host "Pushed to origin/$branch."