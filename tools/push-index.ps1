# Push pixelwine-site (project index) with stored credential; never prints it.
$ErrorActionPreference = 'Continue'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CredMan3 {
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "CredReadW")]
  public static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
  [DllImport("advapi32.dll", SetLastError = true)]
  public static extern void CredFree(IntPtr cred);
}
"@

$ptr = [IntPtr]::Zero
if (-not [CredMan3]::CredRead('git:https://github.com', 1, 0, [ref]$ptr)) { Write-Output 'CREDREAD FAILED'; exit 1 }
try {
  $blobSize = [System.Runtime.InteropServices.Marshal]::ReadInt32($ptr, 32)
  $blobPtr = [System.Runtime.InteropServices.Marshal]::ReadIntPtr($ptr, 40)
  $userPtr = [System.Runtime.InteropServices.Marshal]::ReadIntPtr($ptr, 72)
  $user = [System.Runtime.InteropServices.Marshal]::PtrToStringUni($userPtr)
  $token = ''
  if ($blobSize -gt 0 -and $blobPtr -ne [IntPtr]::Zero) {
    $bytes = New-Object byte[] $blobSize
    [System.Runtime.InteropServices.Marshal]::Copy($blobPtr, $bytes, 0, $blobSize)
    $token = [System.Text.Encoding]::Unicode.GetString($bytes).TrimEnd([char]0)
    if (-not $token -or $token -match '[^\u0020-\u007E]') { $token = [System.Text.Encoding]::UTF8.GetString($bytes).TrimEnd([char]0) }
  }
} finally { [CredMan3]::CredFree($ptr) }
if (-not $token) { Write-Output 'NO TOKEN'; exit 1 }
if ($token.Contains(':')) { $token = $token.Split(':', 2)[1] }

$repo = 'C:\Users\tyrosine\.dsh-qqbot\workspace\pixelwine-site'
cmd /c "git -C `"$repo`" add index.html" | Out-Null
cmd /c "git -C `"$repo`" -c user.name=pixelwine -c user.email=nothing567@pixelwine.com.cn commit -m `"index: add cs10002-review card`" 2>&1" | Select-Object -First 2

$pushUrl = "https://${user}:${token}@github.com/PixelWine/pixelwine.github.io.git"
$pushed = $false
for ($i = 1; $i -le 6 -and -not $pushed; $i++) {
  Write-Output "push attempt $i"
  $out = cmd /c "git -C `"$repo`" -c http.sslBackend=openssl -c http.proxy=http://127.0.0.1:7890 push `"$pushUrl`" master 2>&1"
  if ($LASTEXITCODE -eq 0) { $pushed = $true } else { $out | Select-Object -First 2 | ForEach-Object { "  $_" }; Start-Sleep -Seconds 3 }
}
if ($pushed) { Write-Output 'PUSH OK' } else { Write-Output 'PUSH FAILED'; exit 1 }
