# THE UNINSTALLER'S DATA PAGE, DRIVEN AS A PERSON DRIVES IT, on a hosted Windows runner only (tools/runner/installer-legs.mjs, leg
# uninstall-data). The leg starts the uninstaller with no /S and runs this beside it. It finds the uninstaller's window, reads every
# control's rectangle, asks Windows what stands under the checkbox's centre (WindowFromPoint, which honours z-order and a static's
# HTTRANSPARENT), clicks it where the system would deliver the click (to the window found there, never straight to the box), toggles it
# with the keyboard through the dialog's own Tab and Space, sets the state the pass wants, presses Next, and presses Close at the end.
# Everything it saw is written as one JSON file, rewritten after every step, its "pages" naming each step's visible title and the id-1
# button's text, and "pid" the window's process. It writes and removes nothing else, and stops nothing: the leg stops by pid.
#
#   uninstaller-drive.ps1 -Product <name in the window's title> -Final ticked|unticked -Out <json path> [-Seconds 240]
#   -AfterNext: the box is not on the first page (the desk asks on a page of its own): Next is pressed until the page moves on, and the
#   box waited for.
#   -ViaBack: before the pass itself the box is ticked, left by Back and come back to by Next, then the same with it cleared; "viaBack" is
#   what the box read each time it was shown again.
# "where" names a red's cause: "no window"; "passed unseen", the window reached its last page or closed with the box never on screen;
# "absent", the box never came and the window did not reach its end either.
param([string]$Product, [string]$Final, [string]$Out, [int]$Seconds = 240, [switch]$AfterNext, [switch]$ViaBack)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public struct RECT { public int Left, Top, Right, Bottom; }
public struct POINT { public int X, Y; }
[StructLayout(LayoutKind.Sequential)]
public struct GUITHREADINFO { public int cbSize, flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret; public RECT rcCaret; }
public static class W {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, EnumProc p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint t, ref GUITHREADINFO i);
  [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr SetActiveWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, int m, IntPtr w, IntPtr l, int flags, int ms, out IntPtr r);
  public static List<IntPtr> Tops() { var l = new List<IntPtr>(); EnumWindows((h, p) => { l.Add(h); return true; }, IntPtr.Zero); return l; }
  public static List<IntPtr> Kids(IntPtr top) { var l = new List<IntPtr>(); EnumChildWindows(top, (h, p) => { l.Add(h); return true; }, IntPtr.Zero); return l; }
  public static string Text(IntPtr h) { var s = new StringBuilder(2048); GetWindowText(h, s, s.Capacity); return s.ToString(); }
  public static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, s.Capacity); return s.ToString(); }
}
"@

function Describe($h) {
  $r = New-Object RECT; [void][W]::GetWindowRect($h, [ref]$r)
  [pscustomobject]@{ hwnd = [int64]$h; parent = [int64][W]::GetParent($h); class = [W]::Class($h); text = [W]::Text($h); id = [W]::GetDlgCtrlID($h)
    left = $r.Left; top = $r.Top; right = $r.Right; bottom = $r.Bottom; visible = [W]::IsWindowVisible($h); enabled = [W]::IsWindowEnabled($h) }
}
function MainWindow() {
  foreach ($h in [W]::Tops()) {
    if (-not [W]::IsWindowVisible($h)) { continue }
    if ([W]::Class($h) -ne "#32770") { continue }
    $t = [W]::Text($h)
    if ($t.Contains($Product) -and $t -match "Uninstall|Odinstal") { return $h }
  }
  return [IntPtr]::Zero
}
function State($box) { [int][W]::SendMessage($box, 0x00F0, [IntPtr]::Zero, [IntPtr]::Zero) }   # BM_GETCHECK
function Focus($main) {
  [uint32]$pid2 = 0; $tid = [W]::GetWindowThreadProcessId($main, [ref]$pid2)
  $i = New-Object GUITHREADINFO; $i.cbSize = [Runtime.InteropServices.Marshal]::SizeOf($i)
  [void][W]::GetGUIThreadInfo($tid, [ref]$i); return $i.hwndFocus
}
function Key($main, [int]$vk, [int]$scan) {
  $to = Focus $main; if ($to -eq [IntPtr]::Zero) { $to = $main }
  [void][W]::PostMessage($to, 0x0100, [IntPtr]$vk, [IntPtr](1 + ($scan -shl 16)))
  Start-Sleep -Milliseconds 80
  [void][W]::PostMessage($to, 0x0101, [IntPtr]$vk, [IntPtr](0xC0000001 + ($scan -shl 16)))
  Start-Sleep -Milliseconds 250
}
# A click delivered where the system would deliver it: to whatever WindowFromPoint names at the point, in that window's client
# coordinates. A control laid over the box takes the click and the box stays as it was, which is how a person met this page.
function ClickAt($x, $y) {
  $p = New-Object POINT; $p.X = $x; $p.Y = $y
  $hit = [W]::WindowFromPoint($p)
  $c = New-Object POINT; $c.X = $x; $c.Y = $y; [void][W]::ScreenToClient($hit, [ref]$c)
  $lp = [IntPtr](($c.Y -shl 16) -bor ($c.X -band 0xFFFF))
  [void][W]::PostMessage($hit, 0x0201, [IntPtr]1, $lp); Start-Sleep -Milliseconds 80
  [void][W]::PostMessage($hit, 0x0202, [IntPtr]0, $lp); Start-Sleep -Milliseconds 250
  return $hit
}

$BoxText = "^(Remove my data|Usu. tak.e dane)"
$EndText = "Close|Finish|Zamknij|Zako.cz"
$want = 0; if ($Final -eq "ticked") { $want = 1 }
$facts = [ordered]@{ final = $Final }
$pages = New-Object System.Collections.ArrayList
$facts.pages = $pages
$t0 = Get-Date
$deadline = $t0.AddSeconds($Seconds)
$script:lastSig = ""; $script:boxSeen = $false; $script:refused = ""
function Save() { ($facts | ConvertTo-Json -Depth 6 -Compress) | Set-Content -LiteralPath $Out -Encoding UTF8 }
# THE PAGE AS IT STANDS: the header's title (1037, the outer dialog's own) where it shows, else the inner page's first title (1201, which
# the first and last pages carry with the header hidden), the id-1 button, and the box if it is on screen.
function PageNow($m) {
  $hdr = ""; $inner = ""; $nx = [IntPtr]::Zero; $boxH = [IntPtr]::Zero
  foreach ($k in [W]::Kids($m)) {
    $c = [W]::Class($k); $id = [W]::GetDlgCtrlID($k); $vis = [W]::IsWindowVisible($k)
    if ([W]::GetParent($k) -eq $m) {
      if ($c -eq "Button" -and $id -eq 1) { $nx = $k }
      elseif ($c -eq "Static" -and $id -eq 1037 -and $vis) { $hdr = [W]::Text($k) }
    }
    elseif ($vis -and $c -eq "Static" -and $id -eq 1201 -and -not $inner) { $inner = [W]::Text($k) }
    if ($vis -and $c -eq "Button" -and $boxH -eq [IntPtr]::Zero -and [W]::Text($k) -match $BoxText) { $boxH = $k }
  }
  $title = $hdr; if (-not $title) { $title = $inner }
  $nxText = ""; $nxOn = $false
  if ($nx -ne [IntPtr]::Zero) { $nxText = [W]::Text($nx); $nxOn = ([W]::IsWindowVisible($nx) -and [W]::IsWindowEnabled($nx)) }
  [pscustomobject]@{ title = $title; next = $nxText; nextOn = $nxOn; nextH = $nx; boxH = $boxH; box = ($boxH -ne [IntPtr]::Zero)
    end = ($nxOn -and $nxText -match $EndText) }
}
function Note($step, $pg, $extra) {
  $e = [ordered]@{ s = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1); step = $step; title = $pg.title; next = $pg.next; nextOn = $pg.nextOn; box = $pg.box }
  if ($extra) { foreach ($k in $extra.Keys) { $e[$k] = $extra[$k] } }
  [void]$pages.Add($e); $script:lastSig = $pg.title + "|" + $pg.next + "|" + $pg.nextOn + "|" + $pg.box
  if ($pg.box) { $script:boxSeen = $true }
  Save
}
# A poll: the page is noted only when it differs from the last one noted.
function Watch($m) {
  $pg = PageNow $m
  if (($pg.title + "|" + $pg.next + "|" + $pg.nextOn + "|" + $pg.box) -ne $script:lastSig) { Note "seen" $pg $null }
  return $pg
}
# BM_CLICK can fail in a dialog that is not active, so the window is brought to the front first, its input attached for the call. The
# press is sent with a ceiling, since a page whose show runs its own message loop holds a plain SendMessage until that page is left;
# only a press that returned is known to have been handled, so only that one, with the page unchanged, is ever pressed again.
function Press($m, $btn, $step) {
  [uint32]$p2 = 0; $tid = [W]::GetWindowThreadProcessId($m, [ref]$p2); $me = [W]::GetCurrentThreadId()
  $att = [W]::AttachThreadInput($me, $tid, $true)
  [void][W]::BringWindowToTop($m); [void][W]::SetForegroundWindow($m); [void][W]::SetActiveWindow($m)
  if ($att) { [void][W]::AttachThreadInput($me, $tid, $false) }
  $front = ([W]::GetForegroundWindow() -eq $m)
  $r = [IntPtr]::Zero
  $handled = ([W]::SendMessageTimeout($btn, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero, 0x0002, 5000, [ref]$r) -ne [IntPtr]::Zero)   # BM_CLICK, SMTO_ABORTIFHUNG
  Note $step (PageNow $m) ([ordered]@{ front = $front; handled = $handled })
  return $handled
}
# Polls until $moved holds; answers the page it ended on, or $null where the window has gone.
function WaitPage($m, [int]$secs, [scriptblock]$moved) {
  $until = (Get-Date).AddSeconds($secs); $pg = PageNow $m
  while ((Get-Date) -lt $until) {
    Start-Sleep -Milliseconds 300
    if ((MainWindow) -eq [IntPtr]::Zero) { return $null }
    $pg = Watch $m
    if (& $moved $pg) { return $pg }
  }
  return $pg
}
# Presses id 1 while $here holds, until the page moves on: one press and at most three more, a further press only after the last one
# was handled and the page then stood unchanged for 10 s. $ready, where given, must hold before every press, or nothing is pressed.
function NextUntilMoved($m, [scriptblock]$here, [string]$label, [scriptblock]$ready) {
  $presses = 0
  while ($presses -lt 4 -and (Get-Date) -lt $deadline) {
    $pg = PageNow $m
    if (-not (& $here $pg)) { break }
    if ($ready -and -not (& $ready $pg)) { $script:refused = $label + ": not ready, Next not pressed"; break }
    if (-not $pg.nextOn) { $pg = WaitPage $m 10 { param($q) $q.nextOn }; if ((-not $pg) -or (-not $pg.nextOn)) { break }; continue }
    $handled = Press $m $pg.nextH ($label + " " + ($presses + 1)); $presses++
    $pg = WaitPage $m 10 { param($q) -not (& $here $q) }
    if (-not $pg) { break }
    if ((-not $handled) -and (& $here $pg)) { $pg = WaitPage $m 30 { param($q) -not (& $here $q) }; if (-not $pg) { break } }
  }
  return $presses
}
$Unseen = "passed the data page unseen: the window reached its last page, or closed, with the box never on screen"

$main = [IntPtr]::Zero
while ($main -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300; $main = MainWindow }
if ($main -eq [IntPtr]::Zero) { $facts.error = "no uninstaller window titled with " + $Product; $facts.where = "no window"; Save; exit 0 }
[uint32]$wpid = 0; [void][W]::GetWindowThreadProcessId($main, [ref]$wpid); $facts.pid = [int]$wpid
Start-Sleep -Milliseconds 1500
$first = PageNow $main
for ($i = 0; $i -lt 16 -and -not $first.title -and -not $first.box; $i++) { Start-Sleep -Milliseconds 300; $first = PageNow $main }
Note "found" $first $null
if ($AfterNext -and -not $first.box -and -not $first.end) {
  $welcome = $first.title
  $facts.firstPagePresses = NextUntilMoved $main { param($q) (-not $q.box) -and (-not $q.end) -and $q.title -eq $welcome } "next from the first page" $null
  [void](WaitPage $main 30 { param($q) $q.box -or $q.end })
  Start-Sleep -Milliseconds 800
}
if ((MainWindow) -eq [IntPtr]::Zero) {
  if ($script:boxSeen) { $facts.error = "the window closed before the box could be pressed"; $facts.where = "absent" } else { $facts.error = $Unseen; $facts.where = "passed unseen" }
  $facts.ended = "window gone"; Save; exit 0
}
if ($ViaBack) {
  $seen = New-Object System.Collections.ArrayList
  foreach ($to in 1, 0) {
    $pg = PageNow $main
    if (-not $pg.box) { $facts.backError = "the box was not on screen to be set to " + $to; break }
    if ((State $pg.boxH) -ne $to) { [void](Press $main $pg.boxH ("box to " + $to)) }
    if ((State $pg.boxH) -ne $to) { $facts.backError = "a press left the box at " + (State $pg.boxH) + ", not " + $to; break }
    $back = [IntPtr]::Zero
    foreach ($k in [W]::Kids($main)) { if ([W]::GetParent($k) -eq $main -and [W]::Class($k) -eq "Button" -and [W]::GetDlgCtrlID($k) -eq 3) { $back = $k } }
    if ($back -eq [IntPtr]::Zero -or -not [W]::IsWindowEnabled($back)) { $facts.backError = "no Back button to press"; break }
    [void](Press $main $back ("back with the box at " + $to))
    $pg = WaitPage $main 15 { param($q) (-not $q.box) -and $q.title }
    if ((-not $pg) -or $pg.box) { $facts.backError = "Back did not leave the page"; break }
    $from = $pg.title
    [void](NextUntilMoved $main { param($q) (-not $q.box) -and (-not $q.end) -and $q.title -eq $from } ("next again, box left at " + $to) $null)
    $pg = WaitPage $main 30 { param($q) $q.box -or $q.end }
    if ((-not $pg) -or (-not $pg.box)) { $facts.backError = "the page did not come back"; break }
    Start-Sleep -Milliseconds 800
    [void]$seen.Add((State (PageNow $main).boxH))
  }
  $facts.viaBack = $seen
  Save
}
$facts.dpi = [int][W]::GetDpiForWindow($main)
$facts.main = Describe $main
# Every descendant, in z-order as EnumChildWindows lists it (top first), so a covering sibling is read as such.
$kids = @([W]::Kids($main) | ForEach-Object { Describe $_ })
$facts.controls = $kids
$box = $kids | Where-Object { $_.class -eq "Button" -and $_.visible -and $_.text -match $BoxText } | Select-Object -First 1
$note = $kids | Where-Object { $_.class -eq "Static" -and $_.text -match "^(Catalogs in a folder|Katalogi zapisane)" } | Select-Object -First 1
$text = $kids | Where-Object { $_.class -eq "Static" -and $_.text -match "(Press Next|Aby kontynuowa.)" } | Select-Object -First 1
$facts.box = $box; $facts.note = $note; $facts.text = $text
if (-not $box) {
  $now = Watch $main
  if ($now.end -and -not $script:boxSeen) { $facts.error = $Unseen; $facts.where = "passed unseen" }
  else { $facts.error = "no Remove my data checkbox among the window's controls"; $facts.where = "absent" }
  Save
}
else {
  $hb = [IntPtr]$box.hwnd
  $cx = [int](($box.left + $box.right) / 2); $cy = [int](($box.top + $box.bottom) / 2)
  $p = New-Object POINT; $p.X = $cx; $p.Y = $cy
  $under = Describe ([W]::WindowFromPoint($p))
  $facts.underBoxCentre = $under
  $facts.boxIsHit = ($under.hwnd -eq $box.hwnd)
  $facts.start = State $hb
  # By mouse: click, tick, click again, untick.
  [void](ClickAt $cx $cy); $facts.afterMouse1 = State $hb
  [void](ClickAt $cx $cy); $facts.afterMouse2 = State $hb
  # By keyboard: Tab until the box has the focus (at most 12 presses), then Space.
  $tabs = 0
  while ((Focus $main) -ne $hb -and $tabs -lt 12) { Key $main 0x09 0x0F; $tabs++ }
  $facts.tabsToBox = $tabs; $facts.boxHasFocus = ((Focus $main) -eq $hb)
  Key $main 0x20 0x39; $facts.afterSpace1 = State $hb
  if ($Final -eq "unticked") { Key $main 0x20 0x39; $facts.afterSpace2 = State $hb }
  $facts.stateAtNext = State $hb
  Note "box set" (PageNow $main) ([ordered]@{ state = $facts.stateAtNext })
  # Next on this page only with the box read back at the state the pass wants, checked before every press.
  $facts.dataPagePresses = NextUntilMoved $main { param($q) $q.box } "next from the data page" { param($q) (State $q.boxH) -eq $want }
  if ($script:refused) { $facts.nextError = "the box stood at " + (State $hb) + ", not " + $want + "; Next was not pressed" }
}
# To the end: Close or Finish is pressed whenever it shows, and the window waited out, for at least 90 s past this point.
$endBy = (Get-Date).AddSeconds(90); if ($deadline -gt $endBy) { $endBy = $deadline }
$closed = ""; $endPresses = 0
if (-not $facts.nextError) {
  while ((Get-Date) -lt $endBy) {
    Start-Sleep -Milliseconds 700
    if ((MainWindow) -eq [IntPtr]::Zero) { $closed = "window gone"; break }
    $pg = Watch $main
    if ($pg.end -and $endPresses -lt 5) {
      if ((-not $script:boxSeen) -and (-not $facts.where)) { $facts.error = $Unseen; $facts.where = "passed unseen" }
      [void](Press $main $pg.nextH ("press " + $pg.next)); $endPresses++; $closed = "pressed " + $pg.next
    }
  }
}
$facts.ended = $closed
Save
