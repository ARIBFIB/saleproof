# Export-Code.ps1
# Run from project root:  .\Export-Code.ps1
# Output: saleproof-admin-code.txt (share this file with Claude)

$ErrorActionPreference = 'Stop'
$root    = (Get-Location).Path
$outFile = Join-Path $root 'saleproof-admin-code.txt'

# Folders to skip
$excludeDirs = @('node_modules', '.next', '.git', 'out', 'dist', 'build', 'coverage', '.vercel')

# File types to include
$includeExt = @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss', '.json', '.md', '.ps1', '.html', '.env.example')

# Files to skip (lock files / generated / secrets / the output itself)
$excludeFiles = @('package-lock.json', 'tsconfig.tsbuildinfo', 'yarn.lock', 'pnpm-lock.yaml', 'saleproof-admin-code.txt', 'Export-Code.ps1')

function Test-Excluded([string]$fullPath) {
    $rel = $fullPath.Substring($root.Length).TrimStart('\', '/')
    foreach ($d in $excludeDirs) {
        if ($rel -match "(^|[\\/])$([regex]::Escape($d))([\\/]|$)") { return $true }
    }
    return $false
}

$files = Get-ChildItem -Path $root -Recurse -File -Force |
    Where-Object {
        -not (Test-Excluded $_.FullName) -and
        ($excludeFiles -notcontains $_.Name) -and
        ($includeExt -contains $_.Extension.ToLower()) -and
        ($_.Name -notmatch '^\.env($|\.)' -or $_.Name -eq '.env.example')
    } |
    Sort-Object FullName

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('# PROJECT: saleproof-admin')
[void]$sb.AppendLine("# EXPORTED: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
[void]$sb.AppendLine("# FILES: $($files.Count)")
[void]$sb.AppendLine('')
[void]$sb.AppendLine('# ===== FILE LIST =====')
foreach ($f in $files) {
    [void]$sb.AppendLine('# ' + $f.FullName.Substring($root.Length).TrimStart('\', '/').Replace('\', '/'))
}
[void]$sb.AppendLine('')

foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
    [void]$sb.AppendLine('================================================================')
    [void]$sb.AppendLine("FILE: $rel")
    [void]$sb.AppendLine('================================================================')
    try {
        [void]$sb.AppendLine([System.IO.File]::ReadAllText($f.FullName))
    } catch {
        [void]$sb.AppendLine("<<could not read: $($_.Exception.Message)>>")
    }
    [void]$sb.AppendLine('')
}

[System.IO.File]::WriteAllText($outFile, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Done. $($files.Count) files exported -> $outFile" -ForegroundColor Green