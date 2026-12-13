using System.Diagnostics;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;

namespace Sandrone;

internal static class Bundle
{
    internal static readonly string Home = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "SandroneAtelier");
    internal static readonly string Launcher = Path.Combine(Home, "Launcher", "Sandrone.exe");
    internal static readonly string Root = Path.Combine(Home, "Assets", typeof(Bundle).Module.ModuleVersionId.ToString("N"));
    internal static readonly string Plugin = Path.Combine(Home, "Theme");
    internal static readonly string Desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
    internal static void Ensure()
    {
        if (File.Exists(Path.Combine(Root,"settings.html")) && File.Exists(Path.Combine(Root,"recipe","client.js"))
            && File.Exists(Path.Combine(Root,"index.html")) && File.Exists(Path.Combine(Root,".ready"))) return;
        using var reader = typeof(Bundle).Assembly.GetManifestResourceStream("tea.zip")
            ?? throw new InvalidOperationException("缺少内置主题资源。请使用完整发行版或运行 build.ps1。");
        using var gate = new Mutex(false,@"Local\Sandrone.Assets.v3");
        try { gate.WaitOne(); } catch (AbandonedMutexException) {}
        try
        {
            Directory.CreateDirectory(Root);
            ZipFile.ExtractToDirectory(reader, Root, true);
            File.WriteAllText(Path.Combine(Root,".ready"), "3");
        }
        finally { gate.ReleaseMutex(); }
    }

    // Keep a stable shortcut target even if the user deletes the download.
    internal static bool RunLocal(Mutex gate)
    {
        var self = Application.ExecutablePath;
        if (self.Equals(Launcher, StringComparison.OrdinalIgnoreCase)) return false;
        Directory.CreateDirectory(Path.GetDirectoryName(Launcher)!);
        static byte[] Hash(string file) { using var f = File.OpenRead(file); return SHA256.HashData(f); }
        if (!File.Exists(Launcher) || !Hash(self).SequenceEqual(Hash(Launcher)))
        {
            var temp = Launcher + "." + Guid.NewGuid().ToString("N");
            try
            {
                File.Copy(self, temp);
                File.Move(temp, Launcher, true);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        gate.ReleaseMutex();
        Start("--settings");
        return true;
    }

    internal static void Start(params string[] args)
    {
        var start = new ProcessStartInfo(Launcher) {
            UseShellExecute=false, WorkingDirectory=Path.GetDirectoryName(Launcher)!
        };
        foreach (var arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start) ?? throw new InvalidOperationException("无法启动主题程序。");
    }

    internal static void Write(string path, byte[] data)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        string staging = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllBytes(staging, data);
            File.Move(staging, path, true);
        }
        finally { if (File.Exists(staging)) File.Delete(staging); }
    }

    internal static string Customize(string template, string name, string greeting)
    {
        const string begin = "/*SANDRONE_PREFS*/", end = "/*END_PREFS*/";
        const string original = begin + "{\"name\":\"旅行者\",\"greeting\":\"\"}" + end;
        int index = template.IndexOf(original, StringComparison.Ordinal);
        if (index < 0 || template.LastIndexOf(original,StringComparison.Ordinal) != index)
            throw new InvalidDataException("主题模板版本不匹配，请重新下载发行版。");
        var config = JsonSerializer.Serialize(new { name, greeting }).Replace("/", @"\/");
        return template.Replace(original, begin + config + end, StringComparison.Ordinal);
    }

    internal static async Task<string> InstallDsh(string cli, Preferences prefs)
    {
        string recipe = Path.Combine(Root,"recipe");
        if (Directory.Exists(Plugin) && new DirectoryInfo(Plugin).LinkTarget != null)
            throw new IOException("主题目录已被重定向，未写入文件。");
        string[] files = ["index.js","icon.svg","cordis.patch.yml","locale/zh.json","locale/en.json","package.json","client.js"];
        string text = Customize(File.ReadAllText(Path.Combine(recipe,"client.js")), prefs.Name, prefs.Greeting);
        var old = new Dictionary<string,byte[]?>();
        try
        {
            foreach (string part in files)
            {
                string target = Path.Combine(Plugin,part);
                old[target] = File.Exists(target) ? File.ReadAllBytes(target) : null;
                Write(target, part=="client.js" ? System.Text.Encoding.UTF8.GetBytes(text) : File.ReadAllBytes(Path.Combine(recipe,part)));
            }
            return await DshSetup.InstallAsync(cli,Plugin);
        }
        catch
        {
            foreach(var (path, data) in old)
                if (data!=null) Write(path,data); else if (File.Exists(path)) File.Delete(path);
            throw;
        }
    }

    internal enum LinkAction { Check, Create, Remove }
    internal static void Shortcut(string app, LinkAction action)
    {
        string label = app switch {
            "settings"=>"午后茶歇 · 设置","codex"=>"Codex · 午后茶歇","dsh"=>"DSH · 午后茶歇",
            _=>throw new ArgumentException()
        };
        if(!Directory.Exists(Desktop))throw new IOException("未找到当前用户的桌面文件夹。");
        string path=Path.Combine(Desktop,label+".lnk");
        bool exists=File.Exists(path);
        if(!exists && action!=LinkAction.Create)return;
        object? shell=null, link=null;
        try
        {
            shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true)!)!;
            link=((dynamic)shell).CreateShortcut(path);
            dynamic shortcut=link;
            string arguments="--"+app;
            if(exists && (!string.Equals((string)shortcut.TargetPath,Launcher,StringComparison.OrdinalIgnoreCase)
                || (string)shortcut.Arguments!=arguments))
                throw new IOException("桌面上有另一个同名快捷方式，请先为它改名。「"+label+"」");
            if(action==LinkAction.Remove){File.Delete(path);return;}
            if(action==LinkAction.Check)return;
            shortcut.TargetPath=Launcher;
            shortcut.WorkingDirectory=Path.GetDirectoryName(Launcher);
            shortcut.Arguments=arguments;
            shortcut.Description=label;
            shortcut.IconLocation=(app=="settings" ? Launcher : Path.Combine(Root,"icons",app+".ico"))+",0";
            shortcut.Save();
        }
        finally
        {
            if(link!=null)Marshal.ReleaseComObject(link);
            if(shell!=null)Marshal.ReleaseComObject(shell);
        }
    }
}

internal sealed record Preferences
{
    public string Name {get;init;} = "旅行者";
    public string Greeting {get;init;} = "";
    public string? DshPath {get;init;}
    public string? CodexPath {get;init;}
    public bool Dsh {get;init;}
    public bool Codex {get;init;}
    static string FileName => Path.Combine(Bundle.Home,"preferences.json");
    internal Targets Targets() => new(DshPath,CodexPath);
    internal static Preferences Load()
    {
        if(!File.Exists(FileName))return new();
        try
        {
            var config = JsonSerializer.Deserialize<Preferences>(File.ReadAllText(FileName));
            return config is {Name:not null,Greeting:not null} ? config : new();
        }
        catch(JsonException){return new();}
    }
    internal void Save()=>Bundle.Write(FileName,JsonSerializer.SerializeToUtf8Bytes(this,new JsonSerializerOptions{WriteIndented=true}));
}
