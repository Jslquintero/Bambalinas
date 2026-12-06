import { spawnSync } from 'node:child_process';
import path from 'node:path';

// Solo el comando fijo llega a la línea de comandos. Los datos viajan por stdin.
function dpapi(operation, bytes, errorMessage) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    `$result = [Security.Cryptography.ProtectedData]::${operation}($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)`,
    '[Console]::Write([Convert]::ToBase64String($result))',
  ].join('; ');
  const root = process.env.SystemRoot || 'C:\\Windows';
  const powershell = path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: bytes.toString('base64'), encoding: 'ascii', windowsHide: true, timeout: 10000,
  });
  if (result.status !== 0 || !result.stdout) throw new Error(errorMessage);
  return Buffer.from(result.stdout, 'base64');
}

export function protectJson(value, errorMessage) {
  return dpapi('Protect', Buffer.from(JSON.stringify(value)), errorMessage);
}

export function openJson(bytes, errorMessage) {
  return JSON.parse(dpapi('Unprotect', bytes, errorMessage).toString('utf8'));
}
