namespace Meepliton.Engine;

/// <summary>Collects diagnostics while loading and checking a definition.</summary>
internal sealed class DiagnosticBag
{
    private readonly List<Diagnostic> _items = [];

    /// <summary>When set, collects each rule slot that was written as text: where it is, and its tree as JSON.</summary>
    public Dictionary<string, string>? Trees { get; init; }

    /// <summary>When set, every command a script slot calls is noted here as it is read, whether written as text or as a tree.</summary>
    public HashSet<string>? Commands { get; init; }

    public IReadOnlyList<Diagnostic> Items => _items;
    public bool HasErrors => _items.Any(d => d.Severity == Diagnostic.Error);

    public void Error(string path, string message, int? line = null, int? column = null) =>
        _items.Add(new Diagnostic(Diagnostic.Error, path, message, line, column));

    public void Warning(string path, string message, int? line = null, int? column = null) =>
        _items.Add(new Diagnostic(Diagnostic.Warning, path, message, line, column));

    /// <summary>Reports at a node, resolving its line and column when the slot came from text.</summary>
    public void Error(Slot slot, Node? node, string message)
    {
        var (line, col) = slot.Locate(node);
        Error(slot.Path, message, line, col);
    }

    public void Warning(Slot slot, Node? node, string message)
    {
        var (line, col) = slot.Locate(node);
        Warning(slot.Path, message, line, col);
    }

    public void AddRange(IEnumerable<Diagnostic> items) => _items.AddRange(items);
}

/// <summary>Where a rule slot lives in the definition and, when it was written as text, that text.</summary>
internal sealed record Slot(string Path, string? Text)
{
    public (int? Line, int? Column) Locate(Node? node)
    {
        if (Text is null || node is null || node.Offset < 0) return (null, null);
        return TextPos.Locate(Text, node.Offset);
    }
}

internal static class TextPos
{
    /// <summary>Converts a character offset to a 1-based line and column.</summary>
    public static (int Line, int Column) Locate(string text, int offset)
    {
        offset = Math.Clamp(offset, 0, text.Length);
        int line = 1, col = 1;
        for (var i = 0; i < offset; i++)
        {
            if (text[i] == '\n') { line++; col = 1; }
            else col++;
        }
        return (line, col);
    }
}
