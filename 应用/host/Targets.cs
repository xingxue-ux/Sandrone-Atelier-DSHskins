using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace Sandrone;

// Targets come from installed desktop clients. A manual path must also pass validation.
// The renderer cannot supply file names, URIs, command lines, or environment values.
internal sealed class Targets
{
    // Don't search for DSH when launching Codex or vice versa.
    readonly Lazy<AppPaths.Installation> dsh;
    readonly Lazy<AppPaths.Installation> codex;
    internal string? Dsh => dsh.Value.Path;
    internal string? Codex => codex.Value.Path;
    internal string CodexAppId => codex.Value.AppId;
    internal static string? DshCli(string? dshExe) => AppPaths.DshCli(dshExe);

    internal Targets(string? dshOverride=null,string? codexOverride=null)
    {
        dsh = new(() => AppPaths.Find(true,dshOverride));
        codex = new(() => AppPaths.Find(false,codexOverride));
    }

    internal static bool HasImagePath(Process process,string expected) => HasImagePath(process.Id,expected);
    internal static bool HasImagePath(int id,string expected)
    {
        // Only request permission for the executable path, not process memory.
        using var handle=OpenProcess(0x1000,false,id);
        if(handle.IsInvalid)return false;
        int size=32768;
        var path=new StringBuilder(size);
        return QueryFullProcessImageName(handle,0,path,ref size)
            && string.Equals(path.ToString(),expected,StringComparison.OrdinalIgnoreCase);
    }

    // Search only visible, unowned Electron frames. Do not read window titles.
    // A process list can omit the browser process while exposing renderers.
    internal static nint FindMain(string? file,out uint processId)
    {
        processId=0;
        if(string.IsNullOrEmpty(file))return 0;
        nint hwnd=0;
        for(int count=0;count<512;count++)
        {
            hwnd=FindWindowEx(0,hwnd,"Chrome_WidgetWin_1",null);
            if(hwnd==0)break;
            if(!IsWindowVisible(hwnd) || GetWindow(hwnd,4)!=0 || !GetClientRect(hwnd,out var size) || size.Right<280 || size.Bottom<180)continue;
            GetWindowThreadProcessId(hwnd,out uint id);
            if(id!=0 && HasImagePath((int)id,file))
            {
                processId=id;
                return hwnd;
            }
        }
        return 0;
    }

    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern nint FindWindowEx(nint parent,nint after,string className,string? title);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(nint hwnd);
    [DllImport("user32.dll")] static extern nint GetWindow(nint hwnd,uint command);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(nint hwnd,out uint pid);


    internal string? PathFor(string app)=>app switch {
        "dsh"=>Dsh, "codex"=>Codex, _=>throw new ArgumentException("未知的启动目标")
    };
    internal static bool HasActiveInstance(string path)
    {
        var candidates=Process.GetProcessesByName(Path.GetFileNameWithoutExtension(path));
        try{return candidates.Any(p=>HasImagePath(p,path));}
        finally {foreach(var p in candidates)p.Dispose();}
    }
    internal static bool IsResponsive(nint hwnd)
    {
        if(hwnd==0 || IsIconic(hwnd) || !IsWindowVisible(hwnd) ||
            !GetClientRect(hwnd,out var rect) || rect.Right<280 || rect.Bottom<180) return false;
        if(DwmGetWindowAttribute(hwnd,14,out int cloaked,4)==0 && cloaked!=0)return false;
        // WM_NULL probes the message loop without inspecting text or sending input.
        return SendMessageTimeout(hwnd,0,0,0,0x0002|0x0020,100,out _)!=0;
    }
    internal static bool HasFocus(nint hwnd)=>hwnd!=0 && GetForegroundWindow()==hwnd;
    internal static bool Raise(nint hwnd)
    {
        if(hwnd==0)return false;
        if(IsIconic(hwnd))ShowWindowAsync(hwnd,9);
        return HasFocus(hwnd) || SetForegroundWindow(hwnd);
    }

    // Called before WebView2 initialization, including on machines with no WebView runtime.
    internal uint Activate(string app)
    {
        string? file=PathFor(app);
        var name=app=="dsh" ? "DeepSeek Harness" : "Codex";
        if(!File.Exists(file))
            throw new FileNotFoundException($"未找到可用的 {name} 桌面版，请在主题设置中检查安装路径。");
        if(app=="dsh" || string.IsNullOrEmpty(CodexAppId))
        {
            Program.Note(app+" installed executable");
            using var p=Process.Start(new ProcessStartInfo(file) {
                WorkingDirectory=Path.GetDirectoryName(file)!, UseShellExecute=false,
                WindowStyle=ProcessWindowStyle.Normal
            });
            if(p==null)throw new InvalidOperationException("没有创建客户端进程。");
            uint id=(uint)p.Id;
            if(p.WaitForExit(135) && p.ExitCode!=0)throw new InvalidOperationException($"{name} 进程提前退出（{p.ExitCode:X8}）。");
            return id;
        }
        // Windows resolves the current package even if it updated just before activation.
        object activator = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"),true)!)!;
        try
        {
            ((IApplicationActivationManager)activator).ActivateApplication(CodexAppId, null, 2, out uint pid);
            return pid;
        }
        finally { Marshal.FinalReleaseComObject(activator); }
    }

    [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IApplicationActivationManager
    {
        void ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id,
            [MarshalAs(UnmanagedType.LPWStr)] string? arguments,uint options,out uint processId);
    }

    [StructLayout(LayoutKind.Sequential)] struct Rect {public int Left,Top,Right,Bottom;}
    [DllImport("kernel32.dll")]
    static extern Microsoft.Win32.SafeHandles.SafeProcessHandle OpenProcess(uint access,bool inherit,int id);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
    static extern bool QueryFullProcessImageName(Microsoft.Win32.SafeHandles.SafeProcessHandle process,uint flags,StringBuilder path,ref int size);
    [DllImport("user32.dll")] static extern bool IsIconic(nint hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(nint hwnd, int command);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(nint hwnd);
    [DllImport("user32.dll")] static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetClientRect(nint hwnd,out Rect rect);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(nint hwnd,int attr,out int value,int size);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern nint SendMessageTimeout(nint hwnd,uint message,nuint wParam,nint lParam,uint flags,uint timeout,out nuint result);
}
