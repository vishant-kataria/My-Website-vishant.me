param([switch]$Install)
$ErrorActionPreference = 'Stop'
$secret = Read-Host 'Projects admin password (use a unique password of 15-200 characters)' -AsSecureString
$confirm = Read-Host 'Confirm password' -AsSecureString
try {
    $password = [Net.NetworkCredential]::new('', $secret).Password
    if ($password.Length -lt 15 -or $password.Length -gt 200 -or $password -cne [Net.NetworkCredential]::new('', $confirm).Password) {
        throw 'Passwords must match and be 15-200 characters.'
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes($password)
    $verifier = [Convert]::ToBase64String($bytes) | node (Join-Path $PSScriptRoot 'generate.mjs')
    if ($LASTEXITCODE -ne 0 -or $verifier -notmatch '^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{64}$') { throw 'Generation failed' }
    if ($Install) {
        $project = Get-Content .vercel/project.json -Raw | ConvertFrom-Json
        if ($project.projectId -ne 'prj_whX3bj7TvIrNS9pm9HfglNEXvzKi') { throw 'Wrong Vercel project' }
        $verifier | vercel.cmd env add PROJECTS_ADMIN_SCRYPT production --sensitive --yes
        if ($LASTEXITCODE -ne 0) { throw 'Vercel configuration failed' }
    } else {
        Set-Clipboard -Value $verifier
        Write-Host 'Paste the copied verifier into PROJECTS_ADMIN_SCRYPT and clear your clipboard.'
    }
} finally {
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $secret.Dispose()
    $confirm.Dispose()
    Remove-Variable password, bytes, verifier -ErrorAction SilentlyContinue
}
