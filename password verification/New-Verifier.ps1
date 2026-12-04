$secret = Read-Host 'New Projects admin password' -AsSecureString
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $password = [Net.NetworkCredential]::new('', $secret).Password
    if ($password.Length -lt 1 -or $password.Length -gt 200) { throw 'Use 1 to 200 characters.' }
    $bytes = [Text.Encoding]::UTF8.GetBytes('connect-admin-v2:' + $password)
    $verifier = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '').ToLowerInvariant()
    Set-Clipboard -Value $verifier
    Write-Host 'Paste the copied verifier into PROJECTS_ADMIN_PASSWORD_HASH.'
} finally {
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $sha.Dispose()
    $secret.Dispose()
    Remove-Variable password, bytes, verifier -ErrorAction SilentlyContinue
}
