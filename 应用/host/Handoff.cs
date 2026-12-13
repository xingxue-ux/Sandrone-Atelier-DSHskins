using System.Diagnostics;

namespace Sandrone;

// Shared by the real launcher and the signal-sequence tests. No completion timer.
internal sealed class Readiness
{
    nint last;
    public string Sample(bool started,nint hwnd,bool responsive)
    {
        bool stable=hwnd!=0 && responsive && last==hwnd;
        last=responsive ? hwnd : 0;
        return stable ? "ready" : hwnd!=0 ? "window" : started ? "process" : "starting";
    }

    internal static int Test()
    {
        static void Check(bool ok){if(!ok)throw new InvalidOperationException("阶段判定测试失败");}
        var r=new Readiness();
        Check(r.Sample(false,0,false)=="starting");
        for(int i=0;i<5000;i++)Check(r.Sample(true,0,false)=="process");
        Check(r.Sample(true,42,false)=="window");
        Check(r.Sample(true,42,true)=="window");
        Check(r.Sample(true,42,false)=="window");
        Check(r.Sample(true,42,true)=="window");
        Check(r.Sample(true,24,true)=="window");
        Check(r.Sample(true,0,false)=="process");
        Check(r.Sample(true,24,true)=="window");
        Check(r.Sample(true,24,true)=="ready");
        return 0;
    }
}

internal sealed class Handoff(Targets targets,string app)
{
    readonly Stopwatch time=Stopwatch.StartNew();
    string? path=targets.PathFor(app);
    Task<uint>? launch;
    public bool AlreadyReady {get;private set;}
    public string Stage {get;private set;}="starting";
    public string? Message {get;private set;}
    public string Name=>app=="codex"?"Codex":"DeepSeek Harness";

    internal void Begin()
    {
        time.Restart();
        Program.Note(app+" begin");
        nint existing=Targets.FindMain(path,out _);
        if(existing!=0)
        {
            var raised=Targets.Raise(existing);
            if(Targets.IsResponsive(existing))
            {
                if(!raised) {
                    try {targets.Activate(app);}catch(Exception){Targets.Raise(existing);}
                }
                AlreadyReady=true;
                Set("ready");
                return;
            }
            if(raised)
            {
                launch=Task.FromResult(0u);
                return;
            }
        }
        var result=new TaskCompletionSource<uint>(TaskCreationOptions.RunContinuationsAsynchronously);
        launch=result.Task;
        var worker=new Thread(()=>{
            try {result.TrySetResult(targets.Activate(app));}
            catch(Exception e){result.TrySetException(e);}
        }){IsBackground=false,Name="Activate "+app};
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }
    void Set(string stage,string? message=null)
    {
        if(Stage!=stage) Program.Note($"{app} {stage} +{time.ElapsedMilliseconds}ms");
        Stage=stage;
        Message=message;
    }
    internal async Task Watch(Action<string,string?> changed,Action<nint> done,CancellationToken token)
    {
        var r=new Readiness();
        bool announced=false;
        string? sent=null;
        while(!token.IsCancellationRequested)
        {
            if(launch?.IsFaulted==true)
            {
                var fault=launch.Exception!.GetBaseException();
                Program.Note($"{app} activation failed {fault.GetType().Name} {fault.HResult:X8}");
                Set("error",fault is FileNotFoundException or InvalidOperationException?fault.Message:$"Windows 未能启动 {Name}（{fault.HResult:X8}）。请检查原程序是否已安装。");
                changed(Stage,Message);
                return;
            }
            var started=launch?.IsCompletedSuccessfully==true;
            if(started && !announced)
            {
                announced=true;
                if(path==null || !File.Exists(path))path=new Targets().PathFor(app);
                Set("process");
                changed(Stage,null);
                sent=Stage;
            }
            var sample=await Task.Run(()=>{
                var window=Targets.FindMain(path,out _);
                return (window,ok:Targets.IsResponsive(window));
            });
            if(token.IsCancellationRequested)return;
            string next=r.Sample(started,sample.window,sample.ok);
            if(next=="ready")
            {
                Set(next);changed(Stage,null);done(sample.window);return;
            }
            if(time.Elapsed.TotalSeconds>=18 && next!="window")
                Set("slow","仍在等待 "+Name+" 的窗口，关闭动画不会中断启动。");
            else if(time.Elapsed.TotalSeconds>=18 && next=="window" && !sample.ok)
                Set("slow","窗口还没有响应，关闭动画不会关闭客户端。");
            else Set(next);
            if(sent!=Stage){changed(Stage,Message);sent=Stage;}
            // Warn if there is no window; never pretend a timeout means success.
            if(started && sample.window==0 && time.Elapsed.TotalSeconds>10 &&
               launch!.Result!=0 && path!=null && !Targets.HasImagePath((int)launch.Result,path)
               && !Targets.HasActiveInstance(path))
            {
                Set("error",Name+" 已在显示窗口前退出。可以重试，或从原图标检查客户端。");
                changed(Stage,Message);
                // Still pick up a late window, e.g. a client that restarted to update.
                while(!token.IsCancellationRequested && Targets.FindMain(path,out _)==0)
                    await Task.Delay(450,token);
                continue;
            }
            await Task.Delay(time.Elapsed.TotalSeconds<18 ? 65 : 240,token);
        }
    }
}
