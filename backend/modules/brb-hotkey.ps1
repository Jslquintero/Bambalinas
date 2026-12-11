param([string]$Chord)
$ErrorActionPreference = 'Stop'

# El atajo se registra en el hilo de este proceso y se entrega como WM_HOTKEY.
# El backend recibe una línea «press» por cada pulsación (ready al registrarlo).
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

namespace Bambalinas {
    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X;
        public int Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct MSG {
        public IntPtr hwnd;
        public uint message;
        public UIntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public POINT pt;
    }

    public static class Hotkey {
        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll")]
        public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);
    }
}
"@

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[byte[]]$keys = $Chord.Split(',')
$modifiers = [uint32]0
for ($index = 0; $index -lt $keys.Count - 1; $index++) {
    switch ($keys[$index]) {
        17 { $modifiers = $modifiers -bor 0x0002 } # Ctrl
        18 { $modifiers = $modifiers -bor 0x0001 } # Alt
        16 { $modifiers = $modifiers -bor 0x0004 } # Shift
    }
}
$virtualKey = [uint32]$keys[-1]
# MOD_NOREPEAT: mantener pulsado el atajo no debe alternar la pantalla en bucle.
$modifiers = $modifiers -bor 0x4000

if (-not [Bambalinas.Hotkey]::RegisterHotKey([IntPtr]::Zero, 1, $modifiers, $virtualKey)) {
    $code = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
    [Console]::Error.WriteLine("No se pudo registrar el atajo global (código $code). Otra aplicación puede estar usándolo.")
    exit 1
}

try {
    [Console]::Out.WriteLine('ready')
    [Console]::Out.Flush()
    $message = New-Object Bambalinas.MSG
    while ($true) {
        $result = [Bambalinas.Hotkey]::GetMessage([ref]$message, [IntPtr]::Zero, 0, 0)
        if ($result -eq 0 -or $result -eq -1) { break }
        if ($message.message -eq 0x0312) {
            [Console]::Out.WriteLine('press')
            [Console]::Out.Flush()
        }
    }
} finally {
    [void][Bambalinas.Hotkey]::UnregisterHotKey([IntPtr]::Zero, 1)
}
