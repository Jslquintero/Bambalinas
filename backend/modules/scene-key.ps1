param([string]$Chord)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace StreamBuddy -Name Keyboard -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern uint MapVirtualKey(uint code, uint mapType);
"@
[byte[]]$keys = $Chord.Split(',')
function Send-SceneKey([byte]$key, [uint32]$flags) {
    # Dedicated navigation keys share their scan codes with the numeric keypad.
    if (($key -ge 0x21 -and $key -le 0x28) -or $key -in 0x2D, 0x2E) {
        $flags = $flags -bor 1
    }
    if ($key -eq 0xC0) {
        # KeyboardEvent.code Backquote identifies the physical key above Tab.
        $scan = 0x29
        $key = [StreamBuddy.Keyboard]::MapVirtualKey($scan, 1)
    } else {
        $scan = [StreamBuddy.Keyboard]::MapVirtualKey($key, 0)
    }
    [StreamBuddy.Keyboard]::keybd_event($key, $scan, $flags, [UIntPtr]::Zero)
}
try {
    foreach ($key in $keys) {
        Send-SceneKey $key 0
    }
    Start-Sleep -Milliseconds 90
} finally {
    [Array]::Reverse($keys)
    foreach ($key in $keys) {
        Send-SceneKey $key 2
    }
}
