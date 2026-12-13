using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Sandrone;

static class Program
{
    public static string Root => Bundle.Root;
    public static string Entry=>Path.Combine(Root,"index.html");
    public static string Report(string name)=>Path.Combine(Directory.CreateDirectory(Path.Combine(Bundle.Home,"Diagnostics")).FullName,name);
    static bool diagnostic;
    internal static void Note(string step)
    {
        if(!diagnostic)return;
        try { File.AppendAllText(Report("ui-handoff.log"),DateTime.Now.ToString("HH:mm:ss.fff")+" "+step+Environment.NewLine); }
        catch(Exception e) when(e is IOException or UnauthorizedAccessException){}
    }

    [STAThread]
    static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        diagnostic=args.Contains("--diagnose");
        bool check=args.Contains("--check"), probe=args.Contains("--probe");
        bool demo=probe || args.Contains("--preview");
        if(args.Contains("--codex") && args.Contains("--dsh"))return 64;
        string target=args.Contains("--dsh")?"dsh":"codex";
        int delay=4800;
        foreach(string arg in args)
        {
            if(arg is "--diagnose" or "--check" or "--codex" or "--dsh" or "--preview" or "--probe" or "--plain" or "--test-stages" or "--settings")continue;
            if(probe && arg.StartsWith("--delay=") && int.TryParse(arg[8..],out delay) && delay>=100 && delay<=60000)continue;
            return 64;
        }
        try
        {
            if(args.Contains("--test-stages"))return Readiness.Test();
            if(!demo && !check && !args.Contains("--codex") && !args.Contains("--dsh"))
            {
                using var single=new Mutex(false,@"Local\Sandrone.Settings.v3");
                try { if(!single.WaitOne(0)){MessageBox.Show("请切换到已经打开的「午后茶歇 · 设置」窗口。");return 0;} }
                catch(AbandonedMutexException){}
                CoreWebView2Environment.GetAvailableBrowserVersionString();
                Bundle.Ensure();
                if(Bundle.RunLocal(single))return 0;
                using var settings=new SettingsWindow();
                Application.Run(settings);
                return 0;
            }
            var installed=Preferences.Load().Targets();
            Bundle.Ensure();
            if(check)return Check(installed);
            using var gate=new Mutex(false,@"Local\Sandrone.Splash.v2."+target);
            Handoff? handoff=null;
            if(!demo)
            {
                try { if(!gate.WaitOne(0))return 0; }catch(AbandonedMutexException){}
                handoff=new Handoff(installed,target);
                handoff.Begin();
                if(handoff.AlreadyReady)return 0;
            }
            using var window=new AtelierWindow(installed,target,handoff,probe?delay:0);
            Application.Run(window);
            return window.Result;
        }
        catch(Exception e)
        {
            if(check || probe)File.WriteAllText(Report("diagnostic-error.txt"),e.ToString());
            else MessageBox.Show(e is WebView2RuntimeNotFoundException ? "请先安装 Microsoft Edge WebView2 运行时，再打开设置。" : e.Message,"桑多涅 · 午后茶歇",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
    static int Check(Targets targets)
    {
        string version=CoreWebView2Environment.GetAvailableBrowserVersionString();
        bool codexArt=File.Exists(Path.Combine(Root,"art","codex-intro.svg"));
        bool dshArt=File.Exists(Path.Combine(Root,"art","dsh-intro.svg"));
        bool assets=new[]{"icons/codex.ico","icons/dsh.ico","art/codex.svg","art/dsh.svg","art/codex-first.png","art/dsh-first.png","main.js","theme.css","recipe/client.js","settings.html","settings.js","settings.css"}.All(f=>File.Exists(Path.Combine(Root,f)));
        bool ready=assets && (File.Exists(targets.Codex) || File.Exists(targets.Dsh)) && codexArt && dshArt
             && !string.IsNullOrEmpty(version) && File.Exists(Entry);
        File.WriteAllText(Report("check.json"),JsonSerializer.Serialize(new {
            ready, appId=targets.CodexAppId, codexFound=File.Exists(targets.Codex),
            dshFound=File.Exists(targets.Dsh),codexArt,dshArt,assets,
            dshWindow=Targets.FindMain(targets.Dsh,out _)!=0,codexWindow=Targets.FindMain(targets.Codex,out _)!=0,
            webview=version,index=File.Exists(Entry),launched=false,bridge=2,artOverlay=false
        },new JsonSerializerOptions { WriteIndented=true }));
        return ready ? 0 : 2;
    }
}

sealed class AtelierWindow : Form
{
    const string Domain="sandrone.local";
    readonly string target,initial,testName;
    readonly bool preview;
    readonly int delay;
    bool Probe=>delay>0;
    readonly Targets targets;
    readonly WebView2 view;
    Handoff? handoff;
    CancellationTokenSource stop=new();
    bool ended,loaded,failed;
    public int Result {get; private set;}
    readonly Label fallback;
    internal AtelierWindow(Targets installed,string app,Handoff? run,int sampleDelay)
    {
        targets=installed;target=app;handoff=run;preview=run==null;delay=sampleDelay;
        initial=$"https://{Domain}/index.html?app={target}&preview={(preview ? 1 : 0)}&bridge=2";
        testName="probe-"+target;
        Text=(app=="codex"?"Codex":"DeepSeek Harness")+" · 午后茶歇";
        FormBorderStyle=FormBorderStyle.None;
        StartPosition=FormStartPosition.Manual;
        AutoScaleMode=AutoScaleMode.None;
        BackColor=Color.FromArgb(255,252,247);
        var area=Screen.FromPoint(Cursor.Position).WorkingArea;
        int width=(int)Math.Min(1440*DeviceDpi/96.0,area.Width*.8);
        const double aspect=16.0/9;
        width=Math.Min(width,(int)(area.Height*.86*aspect))/2*2;
        int height=(int)Math.Round(width/aspect);
        Bounds=new Rectangle(area.Left+(area.Width-width)/2,area.Top+(area.Height-height)/2,width,height);
        MaximizedBounds=area;
        if(Probe) {ShowInTaskbar=false; Location=new Point(SystemInformation.VirtualScreen.Left-width-10,SystemInformation.VirtualScreen.Top);}
        string icon=Path.Combine(Program.Root,"icons",target+".ico");
        if(File.Exists(icon))try{Icon=new Icon(icon);}catch(ArgumentException){}
        view=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor,AllowExternalDrop=false};
        Controls.Add(view);
        fallback=new Label{Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,
            BackColor=BackColor,ForeColor=Color.FromArgb(136,47,58),Font=new Font("Georgia",24),
            Text=app=="codex"?"Codex":"DeepSeek Harness"};
        if(!preview)
        {
            var frame=Path.Combine(Program.Root,"art",target+"-first.png");
            try
            {
                if(File.Exists(frame))
                {
                    using var bitmap=Image.FromFile(frame);
                    fallback.BackgroundImage=new Bitmap(bitmap);
                    fallback.BackgroundImageLayout=ImageLayout.Stretch;
                    fallback.Text="";
                    fallback.Disposed+=(_,_)=>fallback.BackgroundImage?.Dispose();
                }
            }
            catch(Exception){ /* A missing poster never blocks startup. */ }
        }
        Controls.Add(fallback);
        fallback.BringToFront();
        FormClosing+=(_,_)=>{ended=true;stop.Cancel();};
        Shown+=Initialize;
        KeyPreview=true;
        KeyDown+=(_,e)=>{if(e.KeyCode==Keys.Escape)Close();};
    }
    protected override bool ShowWithoutActivation=>Probe;

    async void Observe()
    {
        try {await handoff!.Watch(Send,Complete,stop.Token);}
        catch(OperationCanceledException){}
        catch(Exception e){Program.Note("observe "+e.GetType().Name);if(!ended)Close();}
    }
    void Complete(nint window)
    {
        if(ended)return;
        if(WindowState!=FormWindowState.Minimized && (ContainsFocus || Targets.HasFocus(Handle)))
            Targets.Raise(window);
        Close();
    }
    void Send(string stage,string? message)
    {
        if(ended)return;
        if(failed && stage=="error"){Fail(message??"客户端启动失败。");return;}
        if(!loaded)return;
        try {view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new{type="state",stage,app=target,message}));}
        catch(Exception e){Program.Note("render "+e.GetType().Name);}
    }

    async void Initialize(object? sender,EventArgs args)
    {
        try
        {
            if(!preview)Observe();
            if(!File.Exists(Program.Entry)){ Fail("开场文件未找到。");return; }
            string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SandroneAtelier","Browser");
            try { Directory.CreateDirectory(profile); }
            catch (UnauthorizedAccessException)
            {
                profile=Program.Report(".webview");
                Directory.CreateDirectory(profile);
            }
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(ended)return;
            await view.EnsureCoreWebView2Async(env);
            if(ended)return;
            var core=view.CoreWebView2;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsWebMessageEnabled=true;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsNonClientRegionSupportEnabled=true;
            core.SetVirtualHostNameToFolderMapping(Domain,Program.Root,CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting+=(_,e)=>e.Cancel=!IsEntry(e.Uri);
            core.FrameNavigationStarting+=(_,e)=>e.Cancel=true;
            core.NewWindowRequested+=(_,e)=>e.Handled=true;
            core.DownloadStarting+=(_,e)=>e.Cancel=true;
            core.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
            core.LaunchingExternalUriScheme+=(_,e)=>e.Cancel=true;
            core.WebMessageReceived+=Receive;
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=(_,e)=>{
                if(!IsAsset(e.Request.Uri) || e.Request.Method!="GET")
                    e.Response=env.CreateWebResourceResponse(Stream.Null,403,"Forbidden","Content-Type: text/plain");
            };
            core.NavigationCompleted+=Loaded;
            core.ProcessFailed+=(_,e)=>{
                if(e.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.BrowserProcessExited)
                    Fail("主题渲染进程意外退出，请重新启动。");
            };
            core.Navigate(initial);
        }
        catch(Exception e){ Fail("无法载入本地主题。"+(Probe?e.ToString():e.Message)); }
    }

    static bool IsAsset(string address)
    {
        if(!Uri.TryCreate(address,UriKind.Absolute,out var uri))return false;
        if(uri.Scheme=="data")return address.StartsWith("data:image/",StringComparison.OrdinalIgnoreCase);
        if(uri.Scheme!="https" || uri.Host!=Domain || !uri.IsDefaultPort || uri.UserInfo!="")return false;
        string path=Uri.UnescapeDataString(uri.AbsolutePath);
        if(path.Contains('\\') || path.Contains(':') || path.Contains("..") || path.StartsWith("/host/",StringComparison.OrdinalIgnoreCase))return false;
        return path=="/index.html" || Path.GetExtension(path).ToLowerInvariant() is
            ".css" or ".js" or ".mjs" or ".svg" or ".png" or ".ico" or ".webp" or ".woff2" or ".woff" or ".ttf" or ".json";
    }
    bool IsEntry(string address)=>string.Equals(address.Split('#')[0],initial,StringComparison.Ordinal);
    async void Loaded(object? sender,CoreWebView2NavigationCompletedEventArgs args)
    {
        if(ended)return;
        if(!args.IsSuccess){ Fail("主题页面加载失败。"+args.WebErrorStatus);return; }
        loaded=true;
        fallback.Visible=false;
        if(handoff!=null) Send(handoff.Stage,handoff.Message);
        if(!Probe)return;
        try
        {
            // Diagnostic mode captures only the bundled preview.
            await Task.Delay(delay);
            if(ended)return;
            using var output=File.Create(Program.Report(testName+".png"));
            await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
            File.WriteAllText(Program.Report(testName+".json"),JsonSerializer.Serialize(new {loaded=true,width=view.Width,height=view.Height,preview,target,delay}));
            Close();
        }
        catch(Exception e){Fail("自测失败。"+e.Message);}
    }


    void Receive(object? sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(ended || Probe || !IsEntry(e.Source) || !IsEntry(view.CoreWebView2.Source))return;
        string command;
        try {command=e.TryGetWebMessageAsString();}
        catch(ArgumentException){return;}
        if(command=="close"){BeginInvoke(Close);return;}
        if(command=="minimize"){WindowState=FormWindowState.Minimized;return;}
        if(command!="retry" || preview || handoff?.Stage!="error")return;
        stop.Cancel();
        stop.Dispose();
        stop=new CancellationTokenSource();
        handoff=new Handoff(targets,target);
        handoff.Begin();
        if(handoff.AlreadyReady){BeginInvoke(Close);return;}
        Send(handoff.Stage,null);
        Observe();
    }
    void Fail(string reason)
    {
        if(ended)return;
        if(!preview && handoff!=null && handoff.Stage!="error")
        {
            Program.Note("fallback: splash renderer unavailable");
            failed=true; loaded=false; view.Visible=false;
            fallback.BackgroundImage?.Dispose();fallback.BackgroundImage=null;
            fallback.Font=new Font("Microsoft YaHei UI",14);
            fallback.Text="正在等待 "+handoff.Name+"…    Esc 关闭动画";
            fallback.Visible=true;
            return;
        }
        Result=1;
        if(Probe)File.WriteAllText(Program.Report(testName+".json"),JsonSerializer.Serialize(new{loaded=false,reason}));
        else MessageBox.Show(this,reason,"提线工坊",MessageBoxButtons.OK,MessageBoxIcon.Warning);
        if(!IsDisposed && IsHandleCreated)BeginInvoke(Close);
    }
}

