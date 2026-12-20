Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath ".git")) { Write-Host "Is folder mein .git nahi hai." -ForegroundColor Red; exit 1 }

$branch = "main"
$current = ((git rev-parse --abbrev-ref HEAD) | Select-Object -First 1).ToString().Trim()
if ($current -ne $branch) {
    Write-Host "Aap '$current' branch par hain. Pehle chalao: git checkout main" -ForegroundColor Yellow
    exit 1
}

Write-Host "GitHub se latest code la raha hoon..." -ForegroundColor Cyan
git fetch origin $branch
if ($LASTEXITCODE -ne 0) { Write-Host "Fetch fail ho gaya (internet ya GitHub login ka masla)." -ForegroundColor Red; exit 1 }

# fetch + rebase alag alag: "Cannot rebase onto multiple branches" wala error nahi aata.
# --autostash: aapki uncommitted changes side mein rakh kar baad mein wapas laga di jati hain
git rebase --autostash "origin/$branch"
if ($LASTEXITCODE -ne 0) {
    Write-Host "Rebase mein conflict aaya. Wapas jane ke liye chalao: git rebase --abort" -ForegroundColor Red
    exit 1
}

git log --oneline -5
Write-Host "Pull ho gaya. Agar package.json badli ho to Frontend/Backend folder mein npm install chalao." -ForegroundColor Green