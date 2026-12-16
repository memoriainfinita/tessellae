# Sends real keys to one window, so that a screen reader's keyboard hook sees
# them. Reads one command per line from stdin and answers one line:
#   activar        brings the window to the front
#   delante        says whether it is in front, without moving it
#   tab|right|...  presses the key, only if that window is in front
# Answers: "ok", "otra" (another window is in front: nothing was sent) or "desconocida".
param([Parameter(Mandatory)][string]$Titulo)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Teclas {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
  public static string Delante() {
    var s = new StringBuilder(512);
    GetWindowText(GetForegroundWindow(), s, 512);
    return s.ToString();
  }
  static void Mandar(byte vk, bool extendida, uint arriba) {
    keybd_event(vk, (byte)MapVirtualKey(vk, 0), (extendida ? 1u : 0u) | arriba, UIntPtr.Zero);
  }
  // Arrows, Home, End and Insert need the extended flag: without it NVDA takes
  // them for the numpad.
  public static void Pulsar(byte vk, bool extendida) {
    Mandar(vk, extendida, 0u);
    Mandar(vk, extendida, 2u);
  }
  // NVDA+Space: switches between browse and focus mode by hand.
  public static void NvdaEspacio() {
    Mandar(0x2D, true, 0u);
    System.Threading.Thread.Sleep(40);
    Pulsar(0x20, false);
    System.Threading.Thread.Sleep(40);
    Mandar(0x2D, true, 2u);
  }
}
'@
$shell = New-Object -ComObject WScript.Shell
$vk = @{ tab = 0x09; enter = 0x0D; escape = 0x1B; end = 0x23; home = 0x24; left = 0x25; up = 0x26; right = 0x27; down = 0x28; 'nvda-espacio' = 0 }
$simples = 'tab', 'enter', 'escape'
[Console]::Out.WriteLine('lista')
while ($null -ne ($orden = [Console]::In.ReadLine())) {
  $delante = [Teclas]::Delante().StartsWith($Titulo)
  if ($orden -eq 'activar') {
    if (-not $delante) {
      [void]$shell.AppActivate($Titulo)
      Start-Sleep -Milliseconds 200
      $delante = [Teclas]::Delante().StartsWith($Titulo)
    }
    $r = if ($delante) { 'ok' } else { 'otra' }
  } elseif ($orden -eq 'delante') {
    $r = if ($delante) { 'ok' } else { 'otra' }
  } elseif (-not $vk.ContainsKey($orden)) {
    $r = 'desconocida'
  } elseif (-not $delante) {
    $r = 'otra'
  } else {
    if ($orden -eq 'nvda-espacio') { [Teclas]::NvdaEspacio() }
    else { [Teclas]::Pulsar([byte]$vk[$orden], $simples -notcontains $orden) }
    $r = 'ok'
  }
  [Console]::Out.WriteLine($r)
}
