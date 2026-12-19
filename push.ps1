param([string]$Message = "update saleproof code")

Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath ".git")) { Write-Host "Is folder mein .git nahi hai." -ForegroundColor Red; exit 1 }

# 1) .gitignore (sirf missing lines add hoti hain)
$rules = @("node_modules/", ".next/", "out/", "dist/", "build/", "coverage/", "_backup/", "uploads/",
           ".env*", "!.env.example", "*.log", "*.pem", "*.key", "*.tsbuildinfo",
           "*-code.txt", "key-files.txt", "audit-report.txt",
           "**/public/downloads/*", "!**/public/downloads/README.txt")
$old = @()
if (Test-Path -LiteralPath ".gitignore") { $old = @(Get-Content -LiteralPath ".gitignore") }
$new = @($rules | Where-Object { $old -notcontains $_ })
if ($new.Count -gt 0) { Set-Content -LiteralPath ".gitignore" -Value ($old + $new) -Encoding ascii }

# 2) Andar wale .git check
$nested = @(Get-ChildItem -Path "Backend", "Frontend" -Recurse -Force -Filter ".git" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch "node_modules" })
if ($nested.Count -gt 0) {
    Write-Host "Ruk gaya: in folders mein alag .git mojood hai:" -ForegroundColor Yellow
    $nested | ForEach-Object { Write-Host "  $($_.FullName)" }
    exit 1
}

# 3) Stage
git add -A
if ($LASTEXITCODE -ne 0) { Write-Host "git add fail ho gaya." -ForegroundColor Red; exit 1 }

# 4) Secret files ka check
$bad = @(git ls-files | Where-Object { $_ -match '(^|/)(\.env[^/]*|[^/]*\.pem|[^/]*\.key|[^/]*serviceAccount[^/]*\.json)$' -and $_ -notmatch '\.env\.example$' })
if ($bad.Count -gt 0) {
    Write-Host "Ruk gaya: ye secret files push ho sakti hain:" -ForegroundColor Red
    $bad | ForEach-Object { Write-Host "  $_" }
    git reset -q
    exit 1
}

# 4b) Bari files (GitHub 100 MB se bari file reject karta hai)
$big = @(git diff --cached --name-only |
    Where-Object { Test-Path -LiteralPath $_ } |
    ForEach-Object { Get-Item -LiteralPath $_ } |
    Where-Object { $_.Length -gt 50MB })
if ($big.Count -gt 0) {
    Write-Host "Ruk gaya: ye files 50 MB se bari hain:" -ForegroundColor Red
    $big | ForEach-Object { Write-Host ("  " + $_.FullName + " (" + [math]::Round($_.Length / 1MB) + " MB)") }
    git reset -q
    exit 1
}

# 5) Commit
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) { Write-Host "Commit fail ho gaya." -ForegroundColor Red; exit 1 }
}
$branch = (git rev-parse --abbrev-ref HEAD).Trim()

# 6) Remote ke naye commits (jaise Claude ke antd changes) apne commits ke neeche laao
git pull --rebase origin $branch
if ($LASTEXITCODE -ne 0) {
    Write-Host "Pull/rebase mein conflict aaya. Rebase wapas kar diya, kuch kharab nahi hua." -ForegroundColor Red
    git rebase --abort 2>$null
    exit 1
}

# 7) Push. 403 aaye to purana galat GitHub login (jaise UNMO-LMS) hata kar dobara try
git push -u origin $branch
if ($LASTEXITCODE -ne 0) {
    Write-Host "Push 403: purana GitHub login hata raha hoon. Browser khule to ARIBFIB account se sign in karo." -ForegroundColor Yellow
    "protocol=https`nhost=github.com`n" | git credential reject
    cmdkey /delete:git:https://github.com 2>$null | Out-Null
    git push -u origin $branch
}
if ($LASTEXITCODE -eq 0) { Write-Host "Push ho gaya ($branch)." -ForegroundColor Green }
else { Write-Host "Push fail ho gaya. Check karo ke login ARIBFIB account se hai." -ForegroundColor Red; exit 1 }