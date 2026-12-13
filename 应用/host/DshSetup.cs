using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Sandrone;

/// <summary>Manage only the local DSH desktop theme. DSH owns its profile and lockfile.</summary>
internal static class DshSetup
{
    const string Package = "@local/sandrone-tea";
    const string CloseFirst = "请先保存工作，在系统托盘中完全退出 DeepSeek Harness，然后重试。";
    const string Conflict = "DSH 中有另一个同名插件或链接不一致。为保留原配置，请先在 DSH 的插件管理器中核对。";
    static readonly SemaphoreSlim Gate = new(1, 1);

    internal static Task<string> InstallAsync(string cli, string pluginDir)
        => ChangeAsync(cli, pluginDir, true);

    internal static Task<string> RemoveAsync(string cli, string pluginDir)
        => ChangeAsync(cli, pluginDir, false);

    static bool Same(string? a, string? b) => a != null && b != null &&
        Path.TrimEndingDirectorySeparator(Path.GetFullPath(a)).Equals(
            Path.TrimEndingDirectorySeparator(Path.GetFullPath(b)), StringComparison.OrdinalIgnoreCase);

    static string Home()
    {
        string user = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        string? root = Environment.GetEnvironmentVariable("DSH_HOME");
        if (string.IsNullOrWhiteSpace(root)) return Path.Combine(user, ".dsh");
        if (root == "~") return user;
        if (root.StartsWith("~/") || root.StartsWith(@"~\")) root = Path.Combine(user, root[2..]);
        if (!Path.IsPathFullyQualified(root)) throw new InvalidOperationException("请把 DSH_HOME 设置为绝对路径。");
        return Path.GetFullPath(root);
    }

    readonly record struct State(string? Source, string? Target, bool Enabled);

    static string LinkPath(string profile) => Path.Combine(profile, "node_modules", "@local", "sandrone-tea");
    static State Inspect(string profile)
    {
        using var json = JsonDocument.Parse(File.ReadAllText(Path.Combine(profile, "package.json")));
        var root = json.RootElement;
        string? source = null;
        if (root.TryGetProperty("dependencies", out var deps) && deps.TryGetProperty(Package, out var spec))
        {
            string text = spec.GetString() ?? "";
            if (!text.StartsWith("link:", StringComparison.Ordinal) || text.Length <= 5)
                throw new InvalidOperationException(Conflict);
            source = Path.GetFullPath(text[5..], profile);
        }
        bool enabled = root.TryGetProperty("dsh", out var dsh) && dsh.TryGetProperty("profile", out var config)
            && config.TryGetProperty("bundles", out var bundles) && bundles.EnumerateArray().Any(x =>
                x.ValueKind == JsonValueKind.String && x.GetString() == Package);
        var junction = new DirectoryInfo(LinkPath(profile));
        string? target = junction.LinkTarget == null ? null : junction.ResolveLinkTarget(false)?.FullName;
        if (target == null && junction.Exists) throw new InvalidOperationException(Conflict);
        return new(source, target, enabled);
    }

    static bool OurBundle(string path)
    {
        string file = Path.Combine(path, "package.json");
        string patch = Path.Combine(path, "cordis.patch.yml");
        if (!File.Exists(file) || !File.Exists(patch) || !File.Exists(Path.Combine(path, "client.js"))
            || !File.Exists(Path.Combine(path, "index.js"))) return false;
        using var json = JsonDocument.Parse(File.ReadAllText(file));
        var pkg = json.RootElement;
        return pkg.TryGetProperty("name", out var name) && name.GetString() == Package
            && pkg.TryGetProperty("private", out var local) && local.ValueKind == JsonValueKind.True
            && pkg.TryGetProperty("description", out var desc) && desc.GetString()?.Contains("桑多涅") == true
            && pkg.TryGetProperty("dsh", out var dsh) && dsh.TryGetProperty("bundle", out var bundle)
            && bundle.TryGetProperty("patch", out var entry) && entry.GetString() == "./cordis.patch.yml"
            && File.ReadAllText(patch).Contains("id: sandrone-tea", StringComparison.Ordinal);
    }

    static void RequireClosed()
    {
        var processes = Process.GetProcessesByName("DeepSeek Harness");
        try { if (processes.Any(p => !p.HasExited)) throw new InvalidOperationException(CloseFirst); }
        finally { foreach (var process in processes) process.Dispose(); }
    }

    static async Task<string> ChangeAsync(string cli, string pluginDir, bool install)
    {
        await Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            string home = Home();
            string profile = Path.Combine(home, "profiles", "desktop");
            if (!File.Exists(Path.Combine(profile, "package.json")))
                throw new InvalidOperationException("请先打开一次 DeepSeek Harness，完成初始化后从系统托盘退出，再重试。");
            if (!Path.IsPathFullyQualified(pluginDir)) throw new ArgumentException("缺少主题目录的完整路径。");
            string folder = Path.TrimEndingDirectorySeparator(Path.GetFullPath(pluginDir));
            var before = Inspect(profile);
            if (before.Source != null && before.Target != null && !Same(before.Source, before.Target))
                throw new InvalidOperationException(Conflict);
            if (install)
            {
                if (!OurBundle(folder)) throw new InvalidOperationException("主题文件不完整，请重新解压安装包。");
                if (Same(before.Source, folder) && Same(before.Target, folder)) return Result(before);
                // A legacy project junction can be migrated in one add. Never uninstall first.
                if (before.Source != null && !Same(before.Source, folder) && !OurBundle(before.Source))
                    throw new InvalidOperationException(Conflict);
                if (before.Source == null && before.Target != null && !Same(before.Target, folder))
                    throw new InvalidOperationException(Conflict);
            }
            else
            {
                if (before.Source == null && !before.Enabled && before.Target == null) return "DSH 已没有这个主题。";
                if ((before.Source != null && !Same(before.Source, folder)) ||
                    (before.Target != null && !Same(before.Target, folder)) ||
                    (before.Source == null && before.Enabled))
                    throw new InvalidOperationException(Conflict);
            }
            RequireClosed();
            if (install || before.Source != null)
                await RunAsync(cli, home, install ? folder : null).ConfigureAwait(false);
            var after = Inspect(profile);
            if (install)
            {
                if (!Same(after.Source, folder) || !Same(after.Target, folder))
                    throw new InvalidOperationException("未能确认 DSH 加载的主题目录，请在 DSH 插件管理器中检查。");
                return Result(after);
            }
            if (after.Source != null || after.Enabled) throw new InvalidOperationException("DSH 仍在使用这个主题，请在插件管理器中卸载。");
            // pnpm's hoisted layout may leave an orphaned junction. Remove the verified
            // junction alone, never the target folder or anything inside it.
            if (Same(after.Target, folder))
            {
                var link = new DirectoryInfo(LinkPath(profile));
                if (link.LinkTarget != null && Same(link.ResolveLinkTarget(false)?.FullName, folder))
                    link.Delete(recursive: false);
            }
            return "已从 DSH 移除桑多涅主题。";
        }
        catch (JsonException) { throw new InvalidOperationException("DSH 的配置格式无法识别，请在插件管理器中检查。"); }
        finally { Gate.Release(); }
    }

    static string Result(State state) => state.Enabled ? "已连接 DSH 主题，完整退出后重新打开即可生效。"
        : "主题已安装但当前已停用。请在 DSH 的插件管理器中开启「桑多涅」。";

    static async Task RunAsync(string cli, string home, string? add)
    {
        // Use the same entry as DSH's bundled dsh.cmd, without cmd.exe string expansion.
        if (!Path.IsPathFullyQualified(cli)) throw new InvalidOperationException("未找到 DSH 自带的命令行工具。");
        string root = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(cli)!, @"..\..\..\.."));
        string exe = Path.Combine(root, "DeepSeek Harness.exe");
        if (!Same(AppPaths.DshCli(exe), cli) ||
            !File.ReadAllText(cli).Contains(@"dsh-desktop-host\lib\cli.js", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("此版本的 DSH 命令行入口无法识别，请在 DSH 插件管理器中操作。");
        var start = new ProcessStartInfo(exe)
        {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
        };
        start.Environment["ELECTRON_RUN_AS_NODE"] = "1";
        start.Environment["DSH_HOME"] = home;
        start.Environment["pnpm_config_offline"] = "true";
        start.Environment["pnpm_config_ignore_scripts"] = "true";
        start.Environment["npm_config_offline"] = "true";
        start.Environment["npm_config_ignore_scripts"] = "true";
        foreach (string arg in new[] {
            "--expose-internals", Path.Combine(root, @"resources\app.asar\dsh\node_modules\@deepseek-ai\dsh-desktop-host\lib\cli.js"),
            "plugin", "--profile", "desktop", add == null ? "remove" : "add", add ?? Package,
            "--config.offline=true", "--config.ignore-scripts=true", "--config.fetch-retries=0"
        }) start.ArgumentList.Add(arg);
        // Match metadata already cached by the desktop installer, even in offline mode.
        if (Uri.TryCreate(Environment.GetEnvironmentVariable("DSHM_NPM_MIRROR"), UriKind.Absolute, out var mirror)
            && mirror.Host == "registry.npmmirror.com") start.ArgumentList.Add("--config.registry=https://registry.npmmirror.com/");
        using var p = Process.Start(start) ?? throw new InvalidOperationException("DSH 插件管理器未能启动。");
        p.StandardInput.Close();
        var stdout = p.StandardOutput.ReadToEndAsync();
        var stderr = p.StandardError.ReadToEndAsync();
        await p.WaitForExitAsync().ConfigureAwait(false);
        string diagnostic = await stdout.ConfigureAwait(false) + await stderr.ConfigureAwait(false);
        if (p.ExitCode == 0) return;
        // Do not expose private paths, URLs or unrelated plugin details in dialogs.
        if (diagnostic.Contains("OFFLINE", StringComparison.OrdinalIgnoreCase) ||
            diagnostic.Contains("NO_MATCHING_VERSION", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("DSH 缺少离线依赖缓存，请先在 DSH 插件管理器中修复依赖后重试。");
        if (diagnostic.Contains("lock", StringComparison.OrdinalIgnoreCase) &&
            diagnostic.Contains("timeout", StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException(CloseFirst);
        throw new InvalidOperationException($"DSH 插件操作失败（{p.ExitCode:X8}）。请在 DSH 插件管理器中检查。");
    }
}
