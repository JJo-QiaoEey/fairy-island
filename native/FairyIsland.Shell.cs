using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Text.RegularExpressions;
using System.Windows.Automation;

internal static class Program
{
    private const int ABM_GETSTATE = 4;
    private const int ABM_SETSTATE = 10;
    private const uint ABS_AUTOHIDE = 0x00000001;
    private const uint ABS_ALWAYSONTOP = 0x00000002;
    private const int GWL_EXSTYLE = -20;
    private const int WS_EX_TOOLWINDOW = 0x00000080;
    private const int DWMWA_CLOAKED = 14;
    private const uint SW_SHOW = 5;
    private const uint SW_RESTORE = 9;
    private const uint SW_MINIMIZE = 6;
    private const uint SW_HIDE = 0;

    private const byte VK_LWIN = 0x5B;
    private const byte VK_RWIN = 0x5C;
    private const byte VK_SHIFT = 0x10;
    private const byte VK_CONTROL = 0x11;
    private const byte VK_MENU = 0x12;
    private const byte VK_D = 0x44;
    private const byte VK_VOLUME_MUTE = 0xAD;
    private const byte VK_VOLUME_DOWN = 0xAE;
    private const byte VK_VOLUME_UP = 0xAF;
    private const uint KEYEVENTF_KEYUP = 0x0002;
    private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;

    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;
    private const int WM_CLOSE = 0x0010;
    private const int WM_DESTROY = 0x0002;
    private const int WM_TIMER = 0x0113;
    private const int WM_APP_REVEAL = 0x8001;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOZORDER = 0x0004;
    private const uint SWP_SHOWWINDOW = 0x0040;
    private const uint SWP_HIDEWINDOW = 0x0080;

    private static readonly IntPtr HWND_MESSAGE = new IntPtr(-3);
    private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

    private static IntPtr guardWindow = IntPtr.Zero;
    private static IntPtr hookId = IntPtr.Zero;
    private static LowLevelKeyboardProc hookProc;
    private static bool winDown;
    private static bool winCombo;
    private static bool taskbarShown;
    private static int taskbarShownAt;
    private static bool originalAutoHide;
    private static string parentPidText = "";
    private static string markerPath = "";
    private static bool shuttingDown;

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT
    {
        public int left;
        public int top;
        public int right;
        public int bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct APPBARDATA
    {
        public int cbSize;
        public IntPtr hWnd;
        public int uCallbackMessage;
        public int uEdge;
        public RECT rc;
        public IntPtr lParam;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SYSTEM_POWER_STATUS
    {
        public byte ACLineStatus;
        public byte BatteryFlag;
        public byte BatteryLifePercent;
        public byte SystemStatusFlag;
        public int BatteryLifeTime;
        public int BatteryFullLifeTime;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT
    {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public UIntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WNDCLASS
    {
        public uint style;
        public WndProc lpfnWndProc;
        public int cbClsExtra;
        public int cbWndExtra;
        public IntPtr hInstance;
        public IntPtr hIcon;
        public IntPtr hCursor;
        public IntPtr hbrBackground;
        public string lpszMenuName;
        public string lpszClassName;
    }

    private delegate IntPtr WndProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("shell32.dll")]
    private static extern IntPtr SHAppBarMessage(uint dwMessage, ref APPBARDATA pData);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr childAfter, string className, string windowName);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, uint nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int nIndex);

    [DllImport("user32.dll")]
    private static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr OpenInputDesktop(uint dwFlags, bool fInherit, uint dwDesiredAccess);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetThreadDesktop(IntPtr hDesktop);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool CloseDesktop(IntPtr hDesktop);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern bool LockWorkStation();

    [DllImport("powrprof.dll")]
    private static extern bool SetSuspendState(bool hibernate, bool forceCritical, bool disableWakeEvent);

    [DllImport("kernel32.dll")]
    private static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS lpSystemPowerStatus);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll")]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);

    [DllImport("user32.dll")]
    private static extern IntPtr SetTimer(IntPtr hWnd, IntPtr nIDEvent, uint uElapse, IntPtr lpTimerFunc);

    [DllImport("user32.dll")]
    private static extern bool KillTimer(IntPtr hWnd, IntPtr uIDEvent);

    [DllImport("user32.dll")]
    private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern void PostQuitMessage(int nExitCode);

    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool DestroyWindow(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern ushort RegisterClass(ref WNDCLASS lpWndClass);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateWindowEx(uint dwExStyle, string lpClassName, string lpWindowName,
        uint dwStyle, int x, int y, int nWidth, int nHeight, IntPtr hWndParent, IntPtr hMenu,
        IntPtr hInstance, IntPtr lpParam);

    [DllImport("user32.dll")]
    private static extern IntPtr DefWindowProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG
    {
        public IntPtr hwnd;
        public uint message;
        public UIntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }

    private static int Main(string[] args)
    {
        try
        {
            Console.OutputEncoding = new UTF8Encoding(false);
        }
        catch
        {
            // Detached guard processes have no console attached.
        }
        try
        {
            var utf8Out = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
            utf8Out.AutoFlush = true;
            Console.SetOut(utf8Out);
        }
        catch
        {
            // Keep the default writer if stdout is unavailable.
        }
        try
        {
            string command = args.Length > 0 ? args[0].ToLowerInvariant() : "state";
            switch (command)
            {
                case "guard":
                    parentPidText = args.Length > 1 ? args[1] : "";
                    markerPath = args.Length > 2 ? args[2] : "";
                    return RunGuard();
                case "stop-guard":
                    return StopGuard();
                case "reveal":
                    WriteLine(RevealTaskbar() ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "autohide":
                    SetAutoHide(true);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "restore":
                    SetAutoHide(false);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "state":
                case "status":
                    WriteLine(StateJson());
                    return 0;
                case "win":
                    TapWin();
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "showdesktop":
                    ShowDesktop();
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "volume-up":
                    MediaKey(VK_VOLUME_UP);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "volume-down":
                    MediaKey(VK_VOLUME_DOWN);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "mute":
                    MediaKey(VK_VOLUME_MUTE);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "lock":
                    WriteLine(LockWorkStation() ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "sleep":
                    WriteLine(SetSuspendState(false, false, false) ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "monitor-off":
                    SendMessage((IntPtr)0xffff, 0x0112, (IntPtr)0xF170, (IntPtr)2);
                    WriteLine("{\"ok\":true}");
                    return 0;
                case "windows":
                    WriteLine(WindowsJson());
                    return 0;
                case "foreground":
                    WriteLine(ForegroundJson());
                    return 0;
                case "underlay":
                    WriteLine(UnderlayJson());
                    return 0;
                case "context":
                    WriteLine(ContextJson(args.Length > 1 ? args[1] : ""));
                    return 0;
                case "toolwindow":
                    WriteLine(SetToolWindow(args.Length > 1 ? args[1] : "") ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "focus":
                    WriteLine(FocusWindow(args.Length > 1 ? args[1] : "") ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "minimize":
                    WriteLine(MinimizeWindow(args.Length > 1 ? args[1] : "") ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                case "close":
                    WriteLine(CloseWindow(args.Length > 1 ? args[1] : "") ? "{\"ok\":true}" : "{\"ok\":false}");
                    return 0;
                default:
                    WriteLine("{\"ok\":false,\"error\":\"unknown command\"}");
                    return 2;
            }
        }
        catch (Exception ex)
        {
            WriteLine("{\"ok\":false,\"error\":" + Quote(ex.Message) + "}");
            return 1;
        }
    }

    private static int RunGuard()
    {
        originalAutoHide = (ReadStateFlags() & ABS_AUTOHIDE) != 0;
        // Windows 11 keeps the old work area (the 48px strip at the bottom)
        // reserved if a taskbar is merely hidden. Turning on the shell's
        // auto-hide state first makes the work area fill the screen while the
        // window itself stays hidden.
        SetAutoHide(true);
        HideTaskbars();
        IntPtr hInstance = GetModuleHandle(null);
        WNDCLASS wc = new WNDCLASS();
        wc.lpfnWndProc = GuardWndProc;
        wc.hInstance = hInstance;
        wc.lpszClassName = "FairyIslandGuard";
        RegisterClass(ref wc);
        guardWindow = CreateWindowEx(0, "FairyIslandGuard", "FairyIslandGuard", 0, 0, 0, 0, 0,
            HWND_MESSAGE, IntPtr.Zero, hInstance, IntPtr.Zero);
        if (guardWindow == IntPtr.Zero)
        {
            RestoreTaskbars();
            WriteLine("{\"ok\":false,\"error\":\"guard window failed\"}");
            return 1;
        }

        hookProc = HookCallback;
        hookId = SetWindowsHookEx(WH_KEYBOARD_LL, hookProc, hInstance, 0);
        SetTimer(guardWindow, new IntPtr(1), 220, IntPtr.Zero);

        MSG msg;
        while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0)
        {
            TranslateMessage(ref msg);
            DispatchMessage(ref msg);
        }
        CleanupGuard();
        return 0;
    }

    private static IntPtr GuardWndProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam)
    {
        switch (msg)
        {
            case WM_TIMER:
                GuardTick();
                return IntPtr.Zero;
            case WM_APP_REVEAL:
                taskbarShown = true;
                taskbarShownAt = Environment.TickCount;
                ShowTaskbars();
                return IntPtr.Zero;
            case WM_CLOSE:
                if (!shuttingDown)
                {
                    shuttingDown = true;
                    DestroyWindow(hWnd);
                }
                return IntPtr.Zero;
            case WM_DESTROY:
                PostQuitMessage(0);
                return IntPtr.Zero;
        }
        return DefWindowProc(hWnd, msg, wParam, lParam);
    }

    private static void GuardTick()
    {
        if (!ParentAlive())
        {
            shuttingDown = true;
            DestroyWindow(guardWindow);
            return;
        }
        if (!taskbarShown)
        {
            if (AnyTaskbarVisible()) HideTaskbars();
            return;
        }
        if (TaskbarContextActive())
        {
            // The shell can animate/hide the bar again when Start opens.
            // Re-assert it while the Start menu is active.
            if (!AnyTaskbarVisible()) ShowTaskbars();
            return;
        }
        if (Environment.TickCount - taskbarShownAt < 2200) return;
        if (!TaskbarContextActive())
        {
            taskbarShown = false;
            HideTaskbars();
        }
    }

    private static bool ParentAlive()
    {
        int pid;
        if (!int.TryParse(parentPidText, out pid) || pid <= 0) return true;
        try
        {
            Process p = Process.GetProcessById(pid);
            return !p.HasExited;
        }
        catch
        {
            return false;
        }
    }

    private static void CleanupGuard()
    {
        if (hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(hookId);
            hookId = IntPtr.Zero;
        }
        if (guardWindow != IntPtr.Zero)
        {
            KillTimer(guardWindow, new IntPtr(1));
            guardWindow = IntPtr.Zero;
        }
        RestoreTaskbars();
        if (!string.IsNullOrEmpty(markerPath))
        {
            try { File.Delete(markerPath); } catch { }
        }
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        try
        {
            if (nCode >= 0)
            {
                KBDLLHOOKSTRUCT data = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
                int vk = (int)data.vkCode;
                int message = (int)wParam;
                bool down = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
                bool up = message == WM_KEYUP || message == WM_SYSKEYUP;

                if (vk == VK_LWIN || vk == VK_RWIN)
                {
                    if (down)
                    {
                        winDown = true;
                        winCombo = ModifierDown();
                    }
                    else if (up && winDown)
                    {
                        if (!winCombo)
                        {
                            taskbarShown = true;
                            taskbarShownAt = Environment.TickCount;
                            ShowTaskbars();
                        }
                        winDown = false;
                        winCombo = false;
                    }
                }
                else if (down && winDown)
                {
                    winCombo = true;
                }
            }
        }
        catch { }
        return CallNextHookEx(hookId, nCode, wParam, lParam);
    }

    private static bool ModifierDown()
    {
        return GetAsyncKeyState(VK_SHIFT) < 0
            || GetAsyncKeyState(VK_CONTROL) < 0
            || GetAsyncKeyState(VK_MENU) < 0;
    }

    private static bool TaskbarContextActive()
    {
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero) return false;

        string cls = ClassName(fg);
        if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd"
            || cls == "NotifyIconOverflowWindow" || cls == "TopLevelWindowForOverflowXamlIsland"
            || cls == "MultitaskingViewFrame" || cls == "TaskSwitcherWnd")
            return true;

        string process = ProcessNameOfWindow(fg);
        if (process == "StartMenuExperienceHost" || process == "ShellExperienceHost"
            || process == "SearchHost" || process == "SearchApp")
            return true;

        IntPtr start = FindWindow("Windows.UI.Core.CoreWindow", "Start");
        if (start != IntPtr.Zero && IsWindowVisible(start)) return true;
        return false;
    }

    private static bool AnyTaskbarVisible()
    {
        bool visible = false;
        EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
        {
            string cls = ClassName(hwnd);
            if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd")
            {
                if (IsWindowVisible(hwnd)) { visible = true; return false; }
            }
            return true;
        }, IntPtr.Zero);
        return visible;
    }

    private static void HideTaskbars()
    {
        SetTaskbars(false);
        // Re-enable auto-hide only after hiding, so the next Win reveal can
        // temporarily turn it off and keep the taskbar visible with Start.
        SetAutoHide(true);
    }

    private static void ShowTaskbars()
    {
        // While Start is open, auto-hide can hide the bar again before the
        // Start menu finishes animating. Temporarily pin it visible.
        SetAutoHide(false);
        SetTaskbars(true);
    }

    private static void SetTaskbars(bool show)
    {
        EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
        {
            string cls = ClassName(hwnd);
            if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd")
            {
                if (show)
                {
                    ShowWindow(hwnd, SW_SHOW);
                    SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_SHOWWINDOW);
                }
                else
                {
                    ShowWindow(hwnd, SW_HIDE);
                    SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_HIDEWINDOW);
                }
            }
            return true;
        }, IntPtr.Zero);
    }

    private static void RestoreTaskbars()
    {
        APPBARDATA data = NewData();
        uint flags = ReadStateFlags();
        if (originalAutoHide) flags |= ABS_AUTOHIDE;
        else flags &= ~ABS_AUTOHIDE;
        data.lParam = (IntPtr)flags;
        SHAppBarMessage(ABM_SETSTATE, ref data);
        ShowTaskbars();
    }

    private static int StopGuard()
    {
        IntPtr hwnd = FindWindow("FairyIslandGuard", null);
        if (hwnd == IntPtr.Zero)
        {
            WriteLine("{\"ok\":true,\"running\":false}");
            return 0;
        }
        PostMessage(hwnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
        for (int i = 0; i < 40; i++)
        {
            Thread.Sleep(50);
            if (FindWindow("FairyIslandGuard", null) == IntPtr.Zero)
            {
                WriteLine("{\"ok\":true,\"running\":false}");
                return 0;
            }
        }
        WriteLine("{\"ok\":false,\"running\":true}");
        return 1;
    }

    private static bool RevealTaskbar()
    {
        IntPtr hwnd = FindWindow("FairyIslandGuard", null);
        if (hwnd == IntPtr.Zero) return false;
        return PostMessage(hwnd, WM_APP_REVEAL, IntPtr.Zero, IntPtr.Zero);
    }

    private static APPBARDATA NewData()
    {
        APPBARDATA data = new APPBARDATA();
        data.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
        data.hWnd = FindWindow("Shell_TrayWnd", null);
        return data;
    }

    private static uint ReadStateFlags()
    {
        APPBARDATA data = NewData();
        IntPtr ret = SHAppBarMessage(ABM_GETSTATE, ref data);
        long value = ret.ToInt64();
        if (value == 0 && data.lParam.ToInt64() != 0) value = data.lParam.ToInt64();
        return (uint)value;
    }

    private static void SetAutoHide(bool enabled)
    {
        APPBARDATA data = NewData();
        uint flags = ReadStateFlags();
        if (enabled) flags |= ABS_AUTOHIDE;
        else flags &= ~ABS_AUTOHIDE;
        data.lParam = (IntPtr)flags;
        SHAppBarMessage(ABM_SETSTATE, ref data);
        if (!enabled)
        {
            IntPtr tray = FindWindow("Shell_TrayWnd", null);
            if (tray != IntPtr.Zero)
            {
                ShowWindow(tray, SW_SHOW);
                SetWindowPos(tray, HWND_TOPMOST, 0, 0, 0, 0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            }
        }
    }

    private static string StateJson()
    {
        uint flags = ReadStateFlags();
        IntPtr tray = FindWindow("Shell_TrayWnd", null);
        bool autoHide = (flags & ABS_AUTOHIDE) != 0;
        bool visible = tray != IntPtr.Zero && IsWindowVisible(tray);
        bool guard = FindWindow("FairyIslandGuard", null) != IntPtr.Zero;
        return "{\"ok\":true,\"autoHide\":" + (autoHide ? "true" : "false")
            + ",\"alwaysOnTop\":" + ((flags & ABS_ALWAYSONTOP) != 0 ? "true" : "false")
            + ",\"visible\":" + (visible ? "true" : "false")
            + ",\"guard\":" + (guard ? "true" : "false")
            + ",\"battery\":" + BatteryJson() + "}";
    }

    private static string BatteryJson()
    {
        SYSTEM_POWER_STATUS status;
        if (!GetSystemPowerStatus(out status) || status.BatteryLifePercent == 255)
            return "null";
        bool ac = status.ACLineStatus == 1;
        bool charging = (status.BatteryFlag & 8) != 0;
        return "{\"percent\":" + status.BatteryLifePercent + ",\"ac\":" + (ac ? "true" : "false")
            + ",\"charging\":" + (charging ? "true" : "false") + "}";
    }

    private static void TapWin()
    {
        keybd_event(VK_LWIN, 0, 0, UIntPtr.Zero);
        Thread.Sleep(35);
        keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    private static void ShowDesktop()
    {
        keybd_event(VK_LWIN, 0, 0, UIntPtr.Zero);
        Thread.Sleep(20);
        keybd_event(VK_D, 0, 0, UIntPtr.Zero);
        Thread.Sleep(25);
        keybd_event(VK_D, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
        Thread.Sleep(20);
        keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    private static void MediaKey(byte key)
    {
        keybd_event(key, 0, KEYEVENTF_EXTENDEDKEY, UIntPtr.Zero);
        Thread.Sleep(20);
        keybd_event(key, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    private static string WindowsJson()
    {
        List<string> items = new List<string>();
        EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
        {
            try
            {
                if (!IsWindowVisible(hwnd)) return true;
                if (GetWindow(hwnd, 4) != IntPtr.Zero) return true;
                if ((GetWindowLong(hwnd, GWL_EXSTYLE) & WS_EX_TOOLWINDOW) != 0) return true;
                int cloaked = 0;
                try { DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, sizeof(int)); } catch { }
                if (cloaked != 0) return true;
                int len = GetWindowTextLength(hwnd);
                if (len <= 0) return true;
                StringBuilder title = new StringBuilder(len + 2);
                GetWindowText(hwnd, title, title.Capacity);
                string text = title.ToString().Trim();
                if (text.Length == 0) return true;
                if (text == "Program Manager" || text == "Windows Input Experience" || text == "Microsoft Text Input Application" || text == "Fairy Island") return true;

                uint pid;
                GetWindowThreadProcessId(hwnd, out pid);
                string process = "";
                try { process = Process.GetProcessById((int)pid).ProcessName; } catch { }
                if (process.StartsWith("FairyIsland", StringComparison.OrdinalIgnoreCase)) return true;
                if (items.Count >= 24) return false;
                bool fullscreen = false;
                try
                {
                    RECT rect;
                    if (GetWindowRect(hwnd, out rect))
                    {
                        int screenWidth = GetSystemMetrics(0);
                        int screenHeight = GetSystemMetrics(1);
                        fullscreen = rect.right - rect.left >= screenWidth * 0.9
                            && rect.bottom - rect.top >= screenHeight * 0.9;
                    }
                }
                catch { }
                items.Add("{\"hwnd\":\"" + hwnd.ToInt64() + "\",\"title\":" + Quote(text)
                    + ",\"process\":" + Quote(process) + ",\"fullscreen\":" + (fullscreen ? "true" : "false") + "}");
            }
            catch { }
            return true;
        }, IntPtr.Zero);
        return "[" + string.Join(",", items.ToArray()) + "]";
    }

    private static IntPtr inputDesktopHandle = IntPtr.Zero;

    private static bool AttachInputDesktop()
    {
        try
        {
            // GetForegroundWindow is per desktop. A helper started on the app's
            // virtual desktop therefore sees that desktop's old foreground even
            // after the user switches virtual desktops.
            IntPtr desktop = OpenInputDesktop(0, false, 0x0001 | 0x0100);
            if (desktop == IntPtr.Zero) return false;
            if (!SetThreadDesktop(desktop))
            {
                CloseDesktop(desktop);
                return false;
            }
            if (inputDesktopHandle != IntPtr.Zero && inputDesktopHandle != desktop)
                CloseDesktop(inputDesktopHandle);
            inputDesktopHandle = desktop;
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static string ForegroundJson()
    {
        IntPtr native = GetForegroundWindow();
        if (native != IntPtr.Zero && IsWindowVisible(native) && !IsCloaked(native))
        {
            string nativeJson = WindowInfoJson(native, "native");
            if (nativeJson != null) return nativeJson;
        }

        try
        {
            // UI Automation is the fallback for virtual desktops where the
            // native foreground handle belongs to a cloaked/background window.
            AutomationElement focused = AutomationElement.FocusedElement;
            AutomationElement node = focused;
            AutomationElement top = null;
            while (node != null && node != AutomationElement.RootElement)
            {
                if (node.Current.NativeWindowHandle != 0) top = node;
                node = TreeWalker.ControlViewWalker.GetParent(node);
            }
            if (top != null)
            {
                IntPtr hwnd = new IntPtr(top.Current.NativeWindowHandle);
                if (hwnd != IntPtr.Zero)
                {
                    string uiaJson = WindowInfoJson(hwnd, "uia", top.Current.Name);
                    if (uiaJson != null) return uiaJson;
                }
            }
        }
        catch { }

        AttachInputDesktop();
        native = GetForegroundWindow();
        if (native == IntPtr.Zero)
            return "{\"ok\":false,\"hwnd\":\"0\",\"title\":\"\",\"process\":\"\",\"source\":\"none\"}";
        return WindowInfoJson(native, "fallback") ?? "{\"ok\":false,\"hwnd\":\"0\",\"title\":\"\",\"process\":\"\",\"source\":\"none\"}";
    }

    private static bool IsCloaked(IntPtr hwnd)
    {
        try
        {
            int cloaked = 0;
            DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, sizeof(int));
            return cloaked != 0;
        }
        catch
        {
            return false;
        }
    }

    private static string WindowInfoJson(IntPtr hwnd, string source, string knownTitle = null)
    {
        if (hwnd == IntPtr.Zero) return null;
        int len = GetWindowTextLength(hwnd);
        StringBuilder title = new StringBuilder(Math.Max(len + 2, 2));
        GetWindowText(hwnd, title, title.Capacity);
        string text = knownTitle != null ? knownTitle.Trim() : title.ToString().Trim();
        if (string.IsNullOrEmpty(text))
        {
            IntPtr root = GetAncestor(hwnd, 2);
            if (root != IntPtr.Zero)
            {
                int rootLen = GetWindowTextLength(root);
                StringBuilder rootTitle = new StringBuilder(Math.Max(rootLen + 2, 2));
                GetWindowText(root, rootTitle, rootTitle.Capacity);
                text = rootTitle.ToString().Trim();
                if (text.Length > 0) hwnd = root;
            }
        }
        if (string.IsNullOrEmpty(text)) return null;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        string process = "";
        try { process = Process.GetProcessById((int)pid).ProcessName; } catch { }
        return "{\"ok\":true,\"hwnd\":\"" + hwnd.ToInt64() + "\",\"title\":" + Quote(text)
            + ",\"process\":" + Quote(process) + ",\"source\":" + Quote(source) + "}";
    }

    private static string UnderlayJson()
    {
        IntPtr found = IntPtr.Zero;
        try
        {
            EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
            {
                try
                {
                    if (!IsWindowVisible(hwnd)) return true;
                    if (GetWindowTextLength(hwnd) < 1) return true;
                    string cls = ClassName(hwnd);
                    if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Windows.UI.Core.CoreWindow") return true;
                    string process = ProcessNameOfWindow(hwnd);
                    if (process.StartsWith("FairyIsland", StringComparison.OrdinalIgnoreCase)) return true;
                    found = hwnd;
                    return false;
                }
                catch { return true; }
            }, IntPtr.Zero);
        }
        catch { }
        if (found == IntPtr.Zero) return "{\"ok\":false,\"hwnd\":\"0\",\"title\":\"\",\"process\":\"\"}";
        int len = GetWindowTextLength(found);
        StringBuilder title = new StringBuilder(Math.Max(len + 2, 2));
        GetWindowText(found, title, title.Capacity);
        uint pid;
        GetWindowThreadProcessId(found, out pid);
        string processName = "";
        try { processName = Process.GetProcessById((int)pid).ProcessName; } catch { }
        return "{\"ok\":true,\"hwnd\":\"" + found.ToInt64() + "\",\"title\":" + Quote(title.ToString().Trim())
            + ",\"process\":" + Quote(processName) + "}";
    }

    private static string ContextJson(string hwndText)    {
        try
        {
            IntPtr hwnd = ParseHwnd(hwndText);
            if (hwnd == IntPtr.Zero) hwnd = GetForegroundWindow();
            if (hwnd == IntPtr.Zero) return "{\"ok\":false,\"url\":\"\",\"hints\":[]}";
            AutomationElement root = AutomationElement.FromHandle(hwnd);
            if (root == null) return "{\"ok\":false,\"url\":\"\",\"hints\":[]}";
            string url = "";
            var hints = new List<string>();
            var seen = new HashSet<string>();
            AutomationElementCollection all = root.FindAll(TreeScope.Descendants, Condition.TrueCondition);
            int limit = Math.Min(all.Count, 900);
            for (int i = 0; i < limit; i++)
            {
                AutomationElement element;
                try { element = all[i]; } catch { continue; }
                if (element == null) continue;
                string name = "";
                string type = "";
                try
                {
                    name = string.IsNullOrEmpty(element.Current.Name) ? "" : element.Current.Name.Trim();
                    type = element.Current.ControlType == null ? "" : element.Current.ControlType.ProgrammaticName;
                }
                catch { continue; }
                if (url == "" && type.EndsWith("Edit") && Regex.IsMatch(name, "地址|搜索|Address", RegexOptions.IgnoreCase))
                {
                    try
                    {
                        ValuePattern vp = (ValuePattern)element.GetCurrentPattern(ValuePattern.Pattern);
                        string value = string.IsNullOrEmpty(vp.Current.Value) ? "" : vp.Current.Value.Trim();
                        if (value.StartsWith("http", StringComparison.OrdinalIgnoreCase)) url = SafeUrl(value);
                    }
                    catch { }
                }
                if (name.Length < 2 || name.Length > 80) continue;
                if (!Regex.IsMatch(name, "第[0-9一二三四五六七八九十]+[季集]|第[0-9]+话|第[0-9]+期|正在播放|播放器|剧集|电影|动漫|游戏|原神|绝区零|崩坏|Steam|S[0-9]+E[0-9]+", RegexOptions.IgnoreCase)) continue;
                if (seen.Add(name)) hints.Add(name);
                if (hints.Count >= 8) break;
            }
            var parts = new List<string>();
            for (int i = 0; i < hints.Count; i++) parts.Add(Quote(hints[i]));
            return "{\"ok\":true,\"url\":" + Quote(url) + ",\"hints\":[" + string.Join(",", parts.ToArray()) + "]}";
        }
        catch
        {
            return "{\"ok\":false,\"url\":\"\",\"hints\":[]}";
        }
    }

    private static string SafeUrl(string value)
    {
        Uri uri;
        if (!Uri.TryCreate(value, UriKind.Absolute, out uri)) return "";
        // Do not send path/query/session tokens to the model.
        return uri.Scheme + "://" + uri.Host;
    }

    private static string ClassName(IntPtr hwnd)
    {
        StringBuilder sb = new StringBuilder(256);
        GetClassName(hwnd, sb, sb.Capacity);
        return sb.ToString();
    }

    private static string ProcessNameOfWindow(IntPtr hwnd)
    {
        try
        {
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            return Process.GetProcessById((int)pid).ProcessName;
        }
        catch
        {
            return "";
        }
    }

    private static IntPtr ParseHwnd(string value)
    {
        long raw;
        if (!long.TryParse(value, out raw)) return IntPtr.Zero;
        return new IntPtr(raw);
    }

    private static bool FocusWindow(string value)
    {
        IntPtr hwnd = ParseHwnd(value);
        if (hwnd == IntPtr.Zero) return false;
        ShowWindow(hwnd, SW_RESTORE);
        bool ok = SetForegroundWindow(hwnd);
        if (!ok)
        {
            ShowWindow(hwnd, SW_SHOW);
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            ok = SetForegroundWindow(hwnd);
        }
        return ok;
    }

    private static bool MinimizeWindow(string value)
    {
        IntPtr hwnd = ParseHwnd(value);
        if (hwnd == IntPtr.Zero) return false;
        return ShowWindow(hwnd, SW_MINIMIZE);
    }

    private static bool SetToolWindow(string value)
    {
        IntPtr hwnd = ParseHwnd(value);
        if (hwnd == IntPtr.Zero) return false;
        int style = GetWindowLong(hwnd, GWL_EXSTYLE);
        SetWindowLong(hwnd, GWL_EXSTYLE, style | WS_EX_TOOLWINDOW);
        return true;
    }

    private static bool CloseWindow(string value)
    {
        IntPtr hwnd = ParseHwnd(value);
        if (hwnd == IntPtr.Zero) return false;
        return SendMessage(hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero) != IntPtr.Zero;
    }

    private static string Quote(string value)
    {
        if (value == null) return "null";
        StringBuilder sb = new StringBuilder();
        sb.Append('"');
        foreach (char c in value)
        {
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\b': sb.Append("\\b"); break;
                case '\f': sb.Append("\\f"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ') sb.Append("\\u" + ((int)c).ToString("x4"));
                    else sb.Append(c);
                    break;
            }
        }
        sb.Append('"');
        return sb.ToString();
    }

    private static void WriteLine(string value)
    {
        try
        {
            Console.Out.WriteLine(value);
            Console.Out.Flush();
        }
        catch
        {
            // Detached guard processes have no stdout; state is observed by API.
        }
    }
}
