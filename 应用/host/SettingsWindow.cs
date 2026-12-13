using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;

namespace Sandrone;

internal sealed class SettingsWindow : Form
{
    const string Domain = "settings.sandrone.local";
    const string Url = "https://" + Domain + "/settings.html";
    readonly WebView2 browser = new(){Dock=DockStyle.Fill,AllowExternalDrop=false, DefaultBackgroundColor=Color.FromArgb(255,253,249)};
    Preferences saved = Preferences.Load();
    Preferences draft;
    bool busy;

    internal SettingsWindow()
    {
        draft=saved;
        Text="午后茶歇 · 设置";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.None;
        var area=Screen.FromPoint(Cursor.Position).WorkingArea;
        ClientSize=new Size(Math.Min(area.Width-24,920*DeviceDpi/96),Math.Min(area.Height-56,650*DeviceDpi/96));
        MinimumSize=new Size(Math.Min(720,Width),Math.Min(520,Height));
        BackColor=browser.DefaultBackgroundColor;
        Controls.Add(browser);
        Shown+=Initialize;
        FormClosing+=(_,e)=>{if(busy && e.CloseReason==CloseReason.UserClosing)e.Cancel=true;};
    }

    async void Initialize(object? sender, EventArgs e)
    {
        try
        {
            var env=await CoreWebView2Environment.CreateAsync(null, Path.Combine(Bundle.Home,"Browser"));
            if(IsDisposed)return;
            await browser.EnsureCoreWebView2Async(env);
            var core=browser.CoreWebView2;
            var settings=core.Settings;
            settings.AreDevToolsEnabled=false;
            settings.AreDefaultContextMenusEnabled=false;
            settings.AreBrowserAcceleratorKeysEnabled=false;
            settings.AreHostObjectsAllowed=false;
            settings.IsStatusBarEnabled=false;
            settings.IsGeneralAutofillEnabled=false;
            settings.IsPasswordAutosaveEnabled=false;
            settings.IsZoomControlEnabled=false;
            core.SetVirtualHostNameToFolderMapping(Domain,Bundle.Root,CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting+=(_,a)=>a.Cancel=a.Uri!=Url;
            core.FrameNavigationStarting+=(_,a)=>a.Cancel=true;
            core.NewWindowRequested+=(_,a)=>a.Handled=true;
            core.DownloadStarting+=(_,a)=>a.Cancel=true;
            core.PermissionRequested+=(_,a)=>a.State=CoreWebView2PermissionState.Deny;
            core.LaunchingExternalUriScheme+=(_,a)=>a.Cancel=true;
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=(_,a)=>{
                if(a.Request.Method!="GET" || !a.Request.Uri.StartsWith("https://"+Domain+"/",StringComparison.Ordinal))
                    a.Response=env.CreateWebResourceResponse(Stream.Null,403,"Forbidden","Content-Type: text/plain");
            };
            core.WebMessageReceived+=Receive;
            core.Navigate(Url);
        }
        catch(Exception ex)
        {
            if(IsDisposed)return;
            MessageBox.Show(this,"设置窗口无法打开。请检查 WebView2 运行时。\n"+ex.Message,Text);
            Close();
        }
    }

    void Reply(object value)
    {
        if(!IsDisposed)browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(value));
    }

    async Task State(string? message=null,string? picked=null,bool error=false)
    {
        var t=draft.Targets();
        bool[] found=await Task.Run(()=>new[]{t.Dsh!=null,t.Codex!=null});
        Reply(new{type="state",name=saved.Name,greeting=saved.Greeting,
            installed=saved.Dsh || saved.Codex,selected=new{dsh=saved.Dsh,codex=saved.Codex},dsh=found[0],codex=found[1],message,picked,error});
    }

    sealed record Request(string action,string app,bool dsh,bool codex,string name,string greeting);
    async void Receive(object? sender,CoreWebView2WebMessageReceivedEventArgs args)
    {
        if(busy || args.Source!=Url || args.WebMessageAsJson.Length>4096)return;
        busy=true;
        try
        {
            var r=JsonSerializer.Deserialize<Request>(args.WebMessageAsJson) ?? throw new ArgumentException();
            if(r.action=="init"){await State();return;}
            if(r.action=="detect")
            {
                draft=draft with {DshPath=null,CodexPath=null};
                await State("已重新检测。点击应用后会记住当前选择。","all");
                return;
            }
            if((r.action is "preview" or "pick") && (r.app is "dsh" or "codex"))
            {
                if(r.action=="preview")
                {
                    Bundle.Start("--preview","--"+r.app);
                    Reply(new{message="预览只播放动画，不会启动客户端。按 Esc 关闭。"});
                    return;
                }
                await Task.Yield(); bool dsh=r.app=="dsh";
                using var picker=new OpenFileDialog{Title=dsh?"选择 DeepSeek Harness.exe":"选择 Codex 桌面版程序",
                    Filter="桌面应用 (*.exe)|*.exe",CheckFileExists=true,RestoreDirectory=true};
                if(picker.ShowDialog(this)!=DialogResult.OK){Reply(new{message="保留原来的位置。"});return;}
                string path=picker.FileName;
                var found=await Task.Run(()=>AppPaths.Find(dsh,path));
                if(found.Path==null)throw new InvalidOperationException("无法验证这个程序，请选择官方桌面版的可执行文件。");
                draft=dsh ? draft with {DshPath=path} : draft with {CodexPath=found.AppId=="" ? path : null};
                await State("已找到应用。点击应用后会记住这个位置。",r.app);
                return;
            }
            if(r.action is not ("apply" or "undo") || !(r.dsh || r.codex))throw new ArgumentException("请先选择要调整的应用。");
            bool remove=r.action=="undo";
            string names=r.dsh && r.codex ? "DSH 和 Codex" : r.dsh ? "DSH" : "Codex";
            // Defer the modal dialog until the WebView message dispatch has returned.
            await Task.Yield();
            if(remove && MessageBox.Show(this,"要还原 "+names+" 的主题并移除对应的桌面入口吗？\n会保留个人问候和设置入口。",Text,
                MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)
            {Reply(new{message="已取消，主题保持不变。"});return;}
            if(r.name==null || r.greeting==null || r.name.Length>12 || r.greeting.Length>20)
                throw new ArgumentException("请缩短称呼或欢迎语。");
            var targets=draft.Targets();
            var messages=new List<string>();
            var failures=new List<string>();
            if(!remove)Bundle.Shortcut("settings",Bundle.LinkAction.Create);
            foreach(string app in new[]{"dsh","codex"})
            {
                bool dsh=app=="dsh";
                if(dsh ? !r.dsh : !r.codex)continue;
                try
                {
                    Bundle.Shortcut(app,Bundle.LinkAction.Check);
                    if(!remove && targets.PathFor(app)==null)throw new InvalidOperationException("未找到程序，请手动选择。");
                    var next=dsh ? saved with {Name=remove?saved.Name:r.name.Trim(), Greeting=remove?saved.Greeting:r.greeting.Trim(),
                        DshPath=draft.DshPath, Dsh=!remove} : saved with { CodexPath=draft.CodexPath, Codex=!remove };
                    if(dsh)
                    {
                        string cli=Targets.DshCli(targets.Dsh) ?? throw new InvalidOperationException("未找到内置命令行，请检查 DSH 安装位置和版本。");
                        messages.Add(remove ? await DshSetup.RemoveAsync(cli,Bundle.Plugin) : await Bundle.InstallDsh(cli,next));
                    }
                    else messages.Add(remove ? Palette.Remove() : Palette.Apply());
                    next.Save();
                    saved=next;
                    Bundle.Shortcut(app,remove ? Bundle.LinkAction.Remove : Bundle.LinkAction.Create);
                }
                catch(Exception ex){failures.Add((dsh?"DSH · ":"Codex · ")+ex.Message);}
            }
            if(!remove && failures.Count==0)messages.Insert(0,"桌面入口已就绪。");
            await State(string.Join(" ",failures.Concat(messages)),error:failures.Count>0);
        }
        catch(Exception ex){Reply(new{error=true,message=ex.Message});}
        finally{busy=false;}
    }
}


