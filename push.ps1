param([string]$Message = "update saleproof code")

Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath ".git")) { Write-Host "Is folder mein .git nahi hai." -ForegroundColor Red; exit 1 }

# 1) .gitignore (sirf missing lines add hoti hain)
$rules = @("node_modules/", ".next/", "out/", "dist/", "build/", "coverage/", "_backup/", "uploads/",
           ".env*", "!.env.example", "*.log", "*.pem", "*.key", "*.tsbuildinfo",
           "*-code.txt", "key-files.txt", "audit-report.txt")
$old = @()
if (Test-Path -LiteralPath ".gitignore") { $old = @(Get-Content -LiteralPath ".gitignore") }
$new = @($rules | Where-Object { $old -notcontains $_ })
if ($new.Count -gt 0) { Set-Content -LiteralPath ".gitignore" -Value ($old + $new) -Encoding ascii }

# 2) Andar wale .git check (warna us folder ka code push nahi hota)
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
    exit 1
}

# 5) Commit aur push
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) { Write-Host "Commit fail ho gaya." -ForegroundColor Red; exit 1 }
}
git push -u origin main
if ($LASTEXITCODE -eq 0) { Write-Host "Push ho gaya." -ForegroundColor Green }
else { Write-Host "Push fail ho gaya." -ForegroundColor Red; exit 1 }