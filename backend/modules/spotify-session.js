import { spawnSync } from 'node:child_process';
import path from 'node:path';

// Only the fixed command reaches the command line. Session data travels through pipes.
function dpapi(operation, bytes) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    `$result = [Security.Cryptography.ProtectedData]::${operation}($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)`,
    '[Console]::Write([Convert]::ToBase64String($result))',
  ].join('; ');
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: bytes.toString('base64'), encoding: 'ascii', windowsHide: true, timeout: 10000,
  });
  if (result.status !== 0 || !result.stdout) throw new Error('Windows no pudo proteger o abrir la sesión de Spotify.');
  return Buffer.from(result.stdout, 'base64');
}

export const spotifySessionProtection = {
  protect: session => dpapi('Protect', Buffer.from(JSON.stringify(session))),
  open: bytes => JSON.parse(dpapi('Unprotect', bytes).toString('utf8')),
};
