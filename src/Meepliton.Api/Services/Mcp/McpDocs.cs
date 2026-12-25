using System.Text;
using System.Text.RegularExpressions;

namespace Meepliton.Api.Services;

/// <summary>
/// The format reference and the designer guide, read from the files copied next to the API (see Meepliton.Api.csproj).
/// A section is addressed by its number ("2", "13.2"); "index" lists them all, "intro" is the text before section 1, and
/// "build" is the guide to making a game through this connection (docs/mcp-guide.md).
/// </summary>
public static partial class McpDocs
{
    private static readonly Lazy<string[]> FormatLines = new(() => File.ReadAllText(Locate("engine-core-format.md", "specs")).ReplaceLineEndings("\n").Split('\n'));
    private static readonly Lazy<string> GuideText = new(() => File.ReadAllText(Locate("designer-guide.md", null)));

    public static string DesignerGuide => GuideText.Value;

    private static readonly Lazy<string> BuildText = new(() => File.ReadAllText(Locate("mcp-guide.md", null)));

    public static string BuildGuide => BuildText.Value;

    private sealed record Heading(int Line, int Level, string Number, string Title);

    [GeneratedRegex(@"^(#{2,4})\s+(\d+(?:\.\d+)*)\.?\s+(.*)$")]
    private static partial Regex NumberedHeading();

    private static string Locate(string file, string? sub)
    {
        var packaged = Path.Combine(AppContext.BaseDirectory, "mcp-docs", file);
        if (File.Exists(packaged)) return packaged;
        // Running from a source checkout without the copy step.
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = sub is null ? Path.Combine(dir.FullName, "docs", file) : Path.Combine(dir.FullName, "docs", sub, file);
            if (File.Exists(candidate)) return candidate;
        }
        throw new FileNotFoundException($"The documentation file {file} was not found next to the API.");
    }

    private static List<Heading> Headings()
    {
        var lines = FormatLines.Value;
        var result = new List<Heading>();
        var inFence = false;
        for (var i = 0; i < lines.Length; i++)
        {
            if (lines[i].StartsWith("```", StringComparison.Ordinal)) { inFence = !inFence; continue; }
            if (inFence) continue;
            var m = NumberedHeading().Match(lines[i]);
            if (m.Success) result.Add(new Heading(i, m.Groups[1].Length, m.Groups[2].Value, m.Groups[3].Value.Trim()));
        }
        return result;
    }

    /// <summary>The Markdown of a section (with its sub-sections), or null when there is no such section.</summary>
    public static string? FormatSection(string section)
    {
        var lines = FormatLines.Value;
        var headings = Headings();
        section = section.Trim().TrimEnd('.');

        if (section.Equals("build", StringComparison.OrdinalIgnoreCase)) return BuildGuide;

        if (section.Equals("index", StringComparison.OrdinalIgnoreCase))
            return "build How to build a game through this connection (read this first)\n" + string.Join('\n', headings.Select(h => $"{new string(' ', (h.Level - 2) * 2)}{h.Number} {h.Title}"));

        if (section.Equals("intro", StringComparison.OrdinalIgnoreCase))
            return string.Join('\n', lines.Take(headings.Count > 0 ? headings[0].Line : lines.Length));

        var at = headings.FindIndex(h => h.Number == section);
        if (at < 0) return null;
        var start = headings[at];
        var end = headings.Skip(at + 1).FirstOrDefault(h => h.Level <= start.Level)?.Line ?? lines.Length;
        var text = new StringBuilder();
        for (var i = start.Line; i < end; i++) text.Append(lines[i]).Append('\n');
        return text.ToString().TrimEnd();
    }
}
