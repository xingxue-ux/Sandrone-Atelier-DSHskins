using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
using Microsoft.Win32;

namespace Sandrone;

/// <summary>Local discovery only. Never run a shortcut, registry command or URI from a candidate.</summary>
internal static class AppPaths
{
    internal readonly record struct Installation(string? Path, string AppId = "");
    const string Family = "OpenAI.Codex_2p2nqsd0c76g0";
    const string Harness = "DeepSeek Harness.exe";
    const string VersionKey = @"Software\Microsoft\Windows\CurrentVersion";
    const StringComparison IgnoreCase = StringComparison.OrdinalIgnoreCase;
    static readonly string[] DshNames = [Harness];
    static readonly string[] CodexNames = ["ChatGPT.exe", "Codex.exe"];

    internal static Installation Find(bool dsh, string? manual)
    {
        bool automatic = string.IsNullOrWhiteSpace(manual);
        string? selected = automatic ? null : LocalPath(manual);
        if (!automatic && selected == null) return new(null);

        if (!dsh)
        {
            foreach (var folder in PackageRoots())
            foreach (string name in CodexNames)
            {
                string exe = Path.Combine(folder, "app", name);
                if (!automatic && !exe.Equals(selected, IgnoreCase)) continue;
                if (DesktopProduct(exe, false)) return new(exe, Family + "!App");
            }
        }
        if (!automatic) return new(ValidStandalone(selected!, dsh) ? selected : null);

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var candidate in Candidates(dsh))
        {
            string? file = LocalPath(candidate);
            if (file != null && seen.Add(file) && ValidStandalone(file, dsh)) return new(file);
        }
        return new(null);
    }

    internal static string? DshCli(string? dshExe)
    {
        var path = LocalPath(dshExe);
        if (path == null || !ValidStandalone(path, true)) return null;
        var cli = Path.Combine(Path.GetDirectoryName(path)!, "resources", "runtime", "cli", "bin", "dsh.cmd");
        return File.Exists(cli) ? cli : null;
    }

    // Reject relative paths, device paths, UNC and alternate streams. Manual entry
    // accepts a quoted full file name, never command-line options or a shell link.
    static string? LocalPath(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        string path = raw.Trim();
        if (path.Length > 2 && path[0] == '"' && path[^1] == '"') path = path[1..^1];
        if (path.Length < 4 || !char.IsAsciiLetter(path[0]) || path[1] != ':' ||
            path[2] is not ('\\' or '/') || path.IndexOf(':', 2) >= 0 ||
            path.IndexOfAny(Path.GetInvalidPathChars()) >= 0) return null;
        try { return Path.GetFullPath(path); }
        catch (Exception e) when (Expected(e)) { return null; }
    }

    static bool DesktopProduct(string file, bool dsh)
    {
        if (!(dsh ? DshNames : CodexNames).Contains(Path.GetFileName(file), StringComparer.OrdinalIgnoreCase)
            || !File.Exists(file)) return false;
        try
        {
            var resources = Path.Combine(Path.GetDirectoryName(file)!, "resources");
            if (!File.Exists(Path.Combine(resources, "app.asar"))) return false;
            var info = FileVersionInfo.GetVersionInfo(file);
            if (dsh) return string.Equals(info.ProductName, "DeepSeek Harness", IgnoreCase);
            return string.Equals(info.ProductName, "Codex", IgnoreCase) ||
                (string.Equals(info.ProductName, "ChatGPT", IgnoreCase) &&
                    (File.Exists(Path.Combine(resources, "codex.exe")) ||
                     File.Exists(Path.Combine(resources, "codex-command-runner.exe"))));
        }
        catch (Exception e) when (Expected(e)) { return false; }
    }

    static bool ValidStandalone(string file, bool dsh)
    {
        if (!DesktopProduct(file, dsh)) return false;
        var publisher = VerifiedPublisher(file);
        return dsh
            ? publisher is "Hangzhou DeepSeek Artificial Intelligence Co., Ltd."
                or "Hangzhou DeepSeek Artificial Intelligence Basic Technology Research Co., Ltd."
            : publisher is "OpenAI OpCo, LLC" or "OpenAI, L.L.C.";
    }

    static bool Expected(Exception e) => e is IOException or SecurityException or UnauthorizedAccessException
        or ArgumentException or NotSupportedException or System.ComponentModel.Win32Exception;

    static IEnumerable<string?> Candidates(bool dsh)
    {
        string[] names = dsh ? DshNames : CodexNames;
        string[] folders = dsh
            ? ["DeepSeek Harness", "deepseek-harness", "deepseekHarness", "dsh-desktop", @"@deepseek-ai\dsh-desktop"]
            : ["Codex", @"OpenAI\Codex", "ChatGPT", @"OpenAI\ChatGPT"];
        string appName = dsh ? "DeepSeek Harness" : "Codex";
        // Extract only a quoted absolute file name. Ignore the command's arguments.
        var protocol = Value(Registry.ClassesRoot, (dsh ? "dsh" : "codex") + @"\shell\open\command");
        if (protocol?.StartsWith('"') == true)
        {
            int end = protocol.IndexOf('"', 1);
            if (end > 1) yield return protocol[1..end];
        }

        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        foreach (var name in names)
            yield return Value(hive, VersionKey + @"\App Paths\" + name);

        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        foreach (string parent in new[] { Path.Combine(local, "Programs"), local,
                    Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) })
        foreach (string folder in folders)
        foreach (string name in names)
            yield return Path.Combine(parent, folder, name);

        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        foreach (string branch in new[] { VersionKey + @"\Uninstall", @"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall" })
        foreach (string id in Keys(hive, branch))
        {
            var key = branch + "\\" + id;
            string? label = Value(hive, key, "DisplayName");
            if (label == null || (!label.StartsWith(appName, IgnoreCase) &&
                (dsh || !label.StartsWith("OpenAI Codex", IgnoreCase)))) continue;
            string? directory = LocalPath(Value(hive, key, "InstallLocation"));
            if (directory != null)
                foreach (var name in names) yield return Path.Combine(directory, name);
            string? icon = Value(hive, key, "DisplayIcon");
            if (string.IsNullOrEmpty(icon)) continue;
            int comma = icon.LastIndexOf(',');
            yield return comma > 0 && int.TryParse(icon[(comma+1)..], out _) ? icon[..comma] : icon;
        }

        foreach (var where in new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.CommonPrograms,
                        Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.CommonDesktopDirectory })
        {
            string folder = Environment.GetFolderPath(where);
            if (LocalPath(folder) == null) continue;
            foreach (string name in names)
            {
                string link = Path.ChangeExtension(name, ".lnk");
                yield return Shortcut(Path.Combine(folder, link));
                yield return Shortcut(Path.Combine(folder, appName, link));
            }
        }
    }

    static string? Value(RegistryKey hive, string path, string? name=null)
    {
        try { using var key = hive.OpenSubKey(path); return key?.GetValue(name) as string; }
        catch (Exception e) when (Expected(e)) { return null; }
    }

    static string[] Keys(RegistryKey hive, string path)
    {
        try { using var key = hive.OpenSubKey(path); return key?.GetSubKeyNames() ?? []; }
        catch (Exception e) when (Expected(e)) { return []; }
    }

    static string? Shortcut(string path)
    {
        if (!File.Exists(path)) return null;
        object? shell = null, link = null;
        try
        {
            var type = Type.GetTypeFromProgID("WScript.Shell");
            if (type == null || (shell = Activator.CreateInstance(type)) == null) return null;
            link = ((dynamic)shell).CreateShortcut(path);
            return ((dynamic)link).TargetPath as string;
        }
        catch (Exception e) when (Expected(e) || e is COMException or
            Microsoft.CSharp.RuntimeBinder.RuntimeBinderException) { return null; }
        finally
        {
            if (link != null) Marshal.ReleaseComObject(link);
            if (shell != null) Marshal.ReleaseComObject(shell);
        }
    }

    static IEnumerable<string> PackageRoots()
    {
        uint count=0, characters=0;
        const int InsufficientBuffer=122;
        if (GetPackagesByPackageFamily(Family, ref count, null, ref characters, 0) != InsufficientBuffer ||
            count is 0 or >256 || characters is 0 or >65536) yield break;
        var names = new nint[count];
        var buffer = Marshal.AllocHGlobal(checked((int)characters * sizeof(char)));
        string?[] packages;
        try
        {
            if (GetPackagesByPackageFamily(Family, ref count, names, ref characters, buffer) != 0) yield break;
            packages = names.Take((int)count).Select(ptr => Marshal.PtrToStringUni(ptr)).ToArray();
        }
        finally { Marshal.FreeHGlobal(buffer); }
        foreach (var package in packages.OfType<string>().OrderByDescending(p =>
                    Version.TryParse(p.Split('_').ElementAtOrDefault(1), out var v) ? v : new Version()))
        {
            uint length=32768;
            var path=new StringBuilder((int)length);
            if (GetPackagePathByFullName(package,ref length,path)==0 && LocalPath(path.ToString()) is { } root)
                yield return root;
        }
    }

    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int GetPackagesByPackageFamily(string family, ref uint count, [Out] nint[]? names,
        ref uint characters, nint buffer);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int GetPackagePathByFullName(string name, ref uint length, StringBuilder path);

    // Authenticode verification is silent and confined to local trust material.
    static string? VerifiedPublisher(string file)
    {
        var policy = new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE");
        var info = new TrustFile { Size=(uint)Marshal.SizeOf<TrustFile>(), Path=Marshal.StringToCoTaskMemUni(file) };
        try
        {
            nint ptr = Marshal.AllocHGlobal((int)info.Size);
            try
            {
                Marshal.StructureToPtr(info, ptr, false);
                var request = new TrustData { Size=(uint)Marshal.SizeOf<TrustData>(), Ui=2, Choice=1, Action=1,
                    File=ptr, Flags=0x1000 /* WTD_CACHE_ONLY_URL_RETRIEVAL */ };
                try
                {
                    if (WinVerifyTrust(-1,ref policy,ref request)!=0 || request.State==0) return null;
                    // Use exactly the signer whose signature was just checked by Windows.
                    nint provider = WTHelperProvDataFromStateData(request.State);
                    if (provider==0) return null;
                    nint signer = WTHelperGetProvSignerFromChain(provider,0,0,0);
                    if (signer==0) return null;
                    nint cert = WTHelperGetProvCertFromChain(signer,0);
                    if (cert==0) return null;
                    nint context = Marshal.PtrToStructure<CertificateHeader>(cert).Context;
                    if (context==0) return null;
                    var subject = new StringBuilder(512);
                    return CertGetNameStringW(context,4,0,0,subject,(uint)subject.Capacity)>1 ?
                        subject.ToString() : null;
                }
                finally
                {
                    request.Action=2;  // WTD_STATEACTION_CLOSE releases the trust provider's data.
                    WinVerifyTrust(-1,ref policy,ref request);
                }
            }
            finally { Marshal.FreeHGlobal(ptr); }
        }
        finally { Marshal.FreeCoTaskMem(info.Path); }
    }

    [StructLayout(LayoutKind.Sequential)]
    struct TrustFile { public uint Size; public nint Path, Handle, KnownSubject; }
    [StructLayout(LayoutKind.Sequential)]
    struct TrustData
    {
        public uint Size;
        public nint Policy, Sip;
        public uint Ui, Revocation, Choice;
        public nint File;
        public uint Action;
        public nint State, Reference;
        public uint Flags, Context;
        public nint SignatureSettings;
    }
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern int WinVerifyTrust(nint hwnd,ref Guid policy,ref TrustData request);
    [StructLayout(LayoutKind.Sequential)]
    struct CertificateHeader { public uint Size; public nint Context; }
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern nint WTHelperProvDataFromStateData(nint state);
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern nint WTHelperGetProvSignerFromChain(nint provider,uint index,int secondary,uint secondaryIndex);
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern nint WTHelperGetProvCertFromChain(nint signer,uint index);
    [DllImport("crypt32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern uint CertGetNameStringW(nint context,uint type,uint flags,nint parameter,StringBuilder text,uint count);
}
