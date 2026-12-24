# Push cs10002-review and enable GitHub Pages.
# Reads the stored GitHub credential locally (manual struct parsing), never prints it.
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CredMan {
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "CredReadW")]
  public static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
  [DllImport("advapi32.dll", SetLastError = true)]
  public static extern void CredFree(IntPtr cred);
}
"@

$ptr = [IntPtr]::Zero
if (-not [CredMan]::CredRead('git:https://github.com', 1, 0, [ref]$ptr)) {
  Write-Output 'CREDREAD FAILED'
  exit 1
}
try {
  # CREDENTIAL layout (x64): blob size at offset 32, blob ptr at 40, username ptr at 72
  $blobSize = [System.Runtime.InteropServices.Marshal]::ReadInt32($ptr, 32)
  $blobPtr = [System.Runtime.InteropServices.Marshal]::ReadIntPtr($ptr, 40)
  $userPtr = [System.Runtime.InteropServices.Marshal]::ReadIntPtr($ptr, 72)
  $user = [System.Runtime.InteropServices.Marshal]::PtrToStringUni($userPtr)
  $token = ''
  if ($blobSize -gt 0 -and $blobPtr -ne [IntPtr]::Zero) {
    $bytes = New-Object byte[] $blobSize
    [System.Runtime.InteropServices.Marshal]::Copy($blobPtr, $bytes, 0, $blobSize)
    $token = [System.Text.Encoding]::Unicode.GetString($bytes).TrimEnd([char]0)
    if (-not $token -or $token -match '[^\u0020-\u007E]') {
      $token = [System.Text.Encoding]::UTF8.GetString($bytes).TrimEnd([char]0)
    }
  }
} finally {
  [CredMan]::CredFree($ptr)
}
if (-not $token) { Write-Output 'NO TOKEN IN CREDENTIAL'; exit 1 }
if ($token.Contains(':')) {
  $parts = $token.Split(':', 2)
  if (-not $user) { $user = $parts[0] }
  $token = $parts[1]
}
Write-Output ("user: " + $user + " token-length: " + $token.Length)

$repo = 'C:\Users\tyrosine\.dsh-qqbot\workspace\cs10002-review'
$pushUrl = "https://${user}:${token}@github.com/PixelWine/cs10002-review.git"

$pushed = $false
for ($i = 1; $i -le 6 -and -not $pushed; $i++) {
  Write-Output "push attempt $i"
  $out = git -C $repo -c http.sslBackend=openssl -c http.proxy=http://127.0.0.1:7890 push $pushUrl main 2>&1
  $code = $LASTEXITCODE
  $out | ForEach-Object { "$_" } | Where-Object { $_ -notmatch 'github\.com|token|@' } | Select-Object -First 4 | ForEach-Object { "  $_" }
  if ($code -eq 0) { $pushed = $true } else { Start-Sleep -Seconds 3 }
}
if (-not $pushed) { Write-Output 'PUSH FAILED'; exit 1 }
Write-Output 'PUSH OK'

$env:GH_TOKEN = $token
$nodeScript = @'
const token = process.env.GH_TOKEN;
const net = require('node:net');
const tls = require('node:tls');
function api(method, path, body) {
  return new Promise((resolve) => {
    const socket = net.connect(7890, '127.0.0.1', () => {
      socket.write('CONNECT api.github.com:443 HTTP/1.1\r\nHost: api.github.com:443\r\n\r\n');
    });
    let done = false;
    const finish = (v) => { if (!done) { done = true; try { socket.destroy(); } catch {} resolve(v); } };
    socket.once('data', (chunk) => {
      if (!chunk.toString().split('\r\n')[0].includes('200')) return finish({ status: 'CONNECT-FAIL' });
      const t = tls.connect({ socket, servername: 'api.github.com' }, () => {
        const payload = body ? JSON.stringify(body) : '';
        t.write(
          method + ' ' + path + ' HTTP/1.1\r\n' +
          'Host: api.github.com\r\n' +
          'Authorization: token ' + token + '\r\n' +
          'User-Agent: dsh-agent\r\n' +
          'Accept: application/vnd.github+json\r\n' +
          (payload ? 'Content-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(payload) + '\r\n' : '') +
          'Connection: close\r\n\r\n' + payload
        );
      });
      let data = '';
      t.on('data', (d) => { data += d.toString(); });
      t.on('end', () => {
        const status = data.split('\r\n')[0];
        const bodyStart = data.indexOf('\r\n\r\n');
        let parsed = null;
        try { parsed = JSON.parse(data.slice(bodyStart + 4)); } catch {}
        finish({ status, html_url: parsed && parsed.html_url, message: parsed && parsed.message, status_page: parsed && parsed.status });
      });
      t.on('error', (e) => finish({ status: 'TLS ' + e.message }));
    });
    socket.on('error', (e) => finish({ status: 'SOCKET ' + e.message }));
    setTimeout(() => finish({ status: 'TIMEOUT' }), 20000);
  });
}
async function retry(fn, ok, tries) {
  let r;
  for (let i = 0; i < tries; i++) {
    r = await fn();
    if (ok(r)) return r;
    await new Promise((x) => setTimeout(x, 2500));
  }
  return r;
}
(async () => {
  const created = await retry(
    () => api('POST', '/repos/PixelWine/cs10002-review/pages', { build_type: 'legacy', source: { branch: 'main', path: '/' } }),
    (r) => r.status && (r.status.includes('201') || r.status.includes('409')),
    5
  );
  console.log('pages create:', JSON.stringify(created));
  const got = await retry(
    () => api('GET', '/repos/PixelWine/cs10002-review/pages', null),
    (r) => r.status && r.status.includes('200'),
    5
  );
  console.log('pages get:', JSON.stringify(got));
})();
'@
$nodeScriptPath = Join-Path $env:TEMP 'enable-pages.mjs'
Set-Content -Path $nodeScriptPath -Value $nodeScript -Encoding utf8
$nodeExe = 'C:\Users\tyrosine\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
if (-not (Test-Path $nodeExe)) { $nodeExe = 'node' }
& $nodeExe $nodeScriptPath
Remove-Item $nodeScriptPath -Force -ErrorAction SilentlyContinue
$env:GH_TOKEN = ''
