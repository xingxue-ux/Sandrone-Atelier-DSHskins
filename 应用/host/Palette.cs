using System.Text;
using System.Text.RegularExpressions;
using Tomlyn;
using Tomlyn.Model;

namespace Sandrone;

// Parse for validation only. Never serialize the user's settings or log TOML diagnostics.
internal static class Palette
{
    const string Marker = "# Sandrone Tea Atelier / 31f9bea2 / ";
    const string Fonts = """{ui = "Microsoft YaHei UI", code = "Cascadia Mono"}""";
    const string Modified = "Codex 主题段已被修改，已保留当前设置。";
    const string Invalid = "无法核对 Codex 配置文件的格式，已保留当前设置。";
    const string Unavailable = "未找到可用的 Codex 配置文件，未修改配色。";
    static readonly UTF8Encoding Utf8 = new(false, true);
    static readonly Regex Header = new(@"^[ \t]*\[[ \t]*desktop[ \t]*\][ \t]*(?:#[^\r\n]*)?(\r?\n)", RegexOptions.Multiline);

    // Keep the exact original layout, including the pre-font version, for reversible upgrades.
    static string Block(string newline, bool legacy = false) => $$"""
        {{Marker}}begin
        appearanceTheme = "light"
        appearanceLightChromeTheme = {accent = "#882F3A", accentSource = "custom", contrast = 45, fonts = {{(legacy ? "{}" : Fonts)}}, ink = "#352C2A", opaqueWindows = true, semanticColors = {diffAdded = "#437656", diffRemoved = "#BD3545", skill = "#916333"}, surface = "#FFFCF7"}
        {{Marker}}end
        """.ReplaceLineEndings(newline) + newline;

    internal static string Apply() => Update(true);
    internal static string Remove() => Update(false);

    // This bitmask distinguishes a complete two-key block from a single existing preference.
    static int Keys(string text)
    {
        if (!Toml.TryToModel<TomlTable>(text, out var root, out _))
            throw new InvalidDataException();
        if (!root.TryGetValue("desktop", out var value)) return 0;
        if (value is not TomlTable desktop) throw new InvalidDataException();
        return (desktop.ContainsKey("appearanceTheme") ? 1 : 0)
             | (desktop.ContainsKey("appearanceLightChromeTheme") ? 2 : 0);
    }

    static (string Text, string Message) Plan(string text, bool apply)
    {
        int first = text.IndexOf(Marker, StringComparison.Ordinal);
        if (first >= 0)
        {
            if (first != 0 && text[first - 1] != '\n') return (text, Modified);
            foreach (string newline in new[] { "\n", "\r\n" })
            foreach (bool legacy in new[] { false, true })
            {
                string owned = Block(newline, legacy);
                if (!text.AsSpan(first).StartsWith(owned, StringComparison.Ordinal)) continue;
                string clean = text.Remove(first, owned.Length);
                if (clean.Contains(Marker, StringComparison.Ordinal) || Keys(text) != 3 || Keys(clean) != 0)
                    return (text, Modified);
                if (!apply) return (clean, "已移除午后茶歇的 Codex 配色和字体，保留其余设置。");
                if (!legacy) return (text, "Codex 已启用午后茶歇配色和字体。");
                string updated = clean.Insert(first, Block(newline));
                if (Keys(updated) != 3) return (text, Invalid);
                return (updated, "已更新午后茶歇的 Codex 字体。");
            }
            return (text, Modified);
        }
        if (!apply) return (text, "没有找到本主题写入的 Codex 设置，已保留原配置。");
        if (Keys(text) != 0) return (text, "Codex 已有自定义外观，已保留原配色和字体。");
        var headers = Header.Matches(text);
        if (headers.Count != 1) return (text, "未能定位 Codex 的 [desktop] 配置段，已保留原配置。");
        var header = headers[0];
        string next = text.Insert(header.Index + header.Length, Block(header.Groups[1].Value));
        if (Keys(next) != 3) return (text, Invalid);
        return (next, "已为 Codex 设置午后茶歇浅色配色和字体。");
    }

    static string Update(bool apply)
    {
        try
        {
            string? home = Environment.GetEnvironmentVariable("CODEX_HOME");
            if (string.IsNullOrEmpty(home))
                home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codex");
            if (!Path.IsPathFullyQualified(home)) return Unavailable;
            string path = Path.Combine(home, "config.toml");
            if (!File.Exists(path) || File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)) return Unavailable;

            using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
            var original = new byte[checked((int)input.Length)];
            input.ReadExactly(original);
            string source = Utf8.GetString(original);
            string bom = source.StartsWith('\uFEFF') ? "\uFEFF" : "";
            var (next, message) = Plan(source[bom.Length..], apply);
            byte[] bytes = Utf8.GetBytes(bom + next);
            if (bytes.AsSpan().SequenceEqual(original)) return message;

            // Replace in the same directory to retain the file's Windows access control list.
            string temporary = Path.Combine(home, $".sandrone-{Guid.NewGuid():N}.tmp");
            var output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            try
            {
                using (output)
                {
                    output.Write(bytes);
                    output.Flush(true);
                }
                if (File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint) ||
                    !File.ReadAllBytes(path).AsSpan().SequenceEqual(original))
                    return "Codex 配置刚刚有变化，未写入。请稍后重试。";
                File.Replace(temporary, path, null);
                if (!File.ReadAllBytes(path).AsSpan().SequenceEqual(bytes))
                    return "Codex 配置在写入后发生变化，请检查当前外观设置。";
            }
            finally
            {
                File.Delete(temporary);
            }
            return message + " 如未生效，请完全退出 Codex 后再打开。";
        }
        catch (Exception ex) when (ex is InvalidDataException or DecoderFallbackException or TomlException)
        {
            return Invalid;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or OverflowException)
        {
            return "无法读写 Codex 配置，请确认文件权限，或完全退出 Codex 后重试。";
        }
    }
}
