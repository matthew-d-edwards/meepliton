using System.Buffers;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// A whole definition as its author would write it today (format reference, 34.4): the keys through <see cref="SchemaUpgrade"/>,
/// then every rule through the rows above. Text stays text and a tree stays a tree. A rule is found by where it sits: the slots
/// the loader reads rules from. A definition that cannot be loaded alone (an expansion, one with parts under a <c>when</c> that
/// clash, one with errors) has its rules found by what they are instead: a JSON string that parses as a rule and calls an old
/// built-in, or an object that reads as a rule tree.
/// </summary>
internal sealed partial class RuleSpelling
{
    private static readonly HashSet<string> StatementOps = ["var", "assign", "if", "foreach", "do"];

    /// <summary>What <see cref="Respelled"/> rebuilt in the rule being read, innermost first. Kept only while a definition is rewritten.</summary>
    private List<(Node Was, Node Now)>? _log;

    /// <summary>Where rules sit, when the definition could be loaded to find out; null to find them by what they look like.</summary>
    private HashSet<string>? _slots;

    public static UpgradeResult Upgrade(JsonElement definition)
    {
        var bag = new DiagnosticBag();
        UpgradeResult Failed(int from, string? path = null, string? message = null)
        {
            if (message is not null) bag.Error(path!, message);
            return new UpgradeResult(null, from, SchemaUpgrade.Current, bag.Items);
        }
        if (definition.ValueKind != JsonValueKind.Object) return Failed(0, "", "A game definition must be a JSON object.");
        if (!definition.TryGetProperty("schemaVersion", out var v) || v.ValueKind != JsonValueKind.Number || !v.TryGetInt32(out var from)
            || from < 1 || from > SchemaUpgrade.Current)
            return Failed(0, "schemaVersion", $"schemaVersion must be a whole number from 1 to {SchemaUpgrade.Current}.");
        var raw = definition.GetRawText();
        if (Encoding.UTF8.GetByteCount(raw) > EngineLimits.Default.MaxDefinitionBytes)
            return Failed(from, "", $"The definition is larger than {EngineLimits.Default.MaxDefinitionBytes / 1024} KB.");
        // The key steps run on a current definition too: an old key in it is an error, as it is to the validator.
        using var keys = SchemaUpgrade.Upgrade(definition, bag, out _);
        if (bag.HasErrors) return Failed(from);
        if (from == SchemaUpgrade.Current) return new UpgradeResult(JsonDocument.Parse(raw, SchemaUpgrade.Deep), from, from, []);
        if (keys is null) return Failed(from, "", "The definition could not be read: a key is written twice in one object, or it is nested too deeply.");
        var rules = new RuleSpelling(from, [.. DefinitionLoader.OwnNames(definition)]) { _log = [] };
        JsonDocument Written(DiagnosticBag errors)
        {
            var buffer = new ArrayBufferWriter<byte>();
            using (var w = new Utf8JsonWriter(buffer, new JsonWriterOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, MaxDepth = 1024 }))
                rules.Write(keys.RootElement, "", w, errors, false);
            return JsonDocument.Parse(buffer.WrittenMemory, SchemaUpgrade.Deep);
        }
        // By slot: sound only when the definition loads alone and every slot it was read from is a place in its JSON. Otherwise by looks.
        var slots = new HashSet<string>();
        if (DefinitionLoader.Load(keys.RootElement, new DiagnosticBag(), EngineLimits.Default, from, slots) is not null && slots.All(slot => At(keys.RootElement, slot)))
            rules._slots = slots;
        var written = Written(bag);
        return bag.HasErrors ? Failed(from) : new UpgradeResult(written, from, SchemaUpgrade.Current, bag.Items);
    }

    /// <summary>True when a path such as <c>phases[0].rules[1].do</c> names something in the definition.</summary>
    private static bool At(JsonElement el, string path)
    {
        foreach (var part in path.Split('.', '['))
        {
            if (part.EndsWith(']') && int.TryParse(part[..^1], out var index))
            {
                if (el.ValueKind != JsonValueKind.Array || index >= el.GetArrayLength()) return false;
                el = el[index];
            }
            else if (el.ValueKind != JsonValueKind.Object || !el.TryGetProperty(part, out el)) return false;
        }
        return true;
    }

    private bool Mentions(string text) => Rows.Any(r => r.Until >= _written && text.Contains(r.Old, StringComparison.Ordinal));

    /// <param name="rule">True inside a slot rules are read from (always, when rules are found by what they look like).</param>
    private void Write(JsonElement el, string path, Utf8JsonWriter w, DiagnosticBag bag, bool rule)
    {
        rule |= _slots is null || _slots.Contains(path);
        if (path.Length > 0 && el.ValueKind is JsonValueKind.Object or JsonValueKind.Array && !Mentions(el.GetRawText()))
        {
            el.WriteTo(w); // nothing in here can be an old call
            return;
        }
        switch (el.ValueKind)
        {
            case JsonValueKind.Object when rule && Tree(el, path, bag, out var now):
                if (now is Stmt s) AstWriter.WriteStmt(w, s);
                else if (now is Expr e) AstWriter.WriteExpr(w, e);
                else el.WriteTo(w);
                break;
            case JsonValueKind.Object:
                w.WriteStartObject();
                foreach (var p in el.EnumerateObject())
                {
                    w.WritePropertyName(p.Name);
                    // 'builder' is editor data the engine never reads (22): carried across byte for byte.
                    if (path.Length == 0 && p.Name == "builder") w.WriteRawValue(p.Value.GetRawText(), skipInputValidation: true);
                    else Write(p.Value, path.Length == 0 ? p.Name : path + "." + p.Name, w, bag, (rule && _slots is null) || p.Name == "when");
                }
                w.WriteEndObject();
                break;
            case JsonValueKind.Array:
                w.WriteStartArray();
                var i = 0;
                foreach (var item in el.EnumerateArray()) Write(item, $"{path}[{i++}]", w, bag, rule);
                w.WriteEndArray();
                break;
            case JsonValueKind.String:
                w.WriteStringValue(rule ? Text(el.GetString()!, path, bag) : el.GetString());
                break;
            default:
                el.WriteTo(w);
                break;
        }
    }

    /// <summary>True when the object reads as a rule tree; <paramref name="now"/> is then the tree respelled, or null when nothing in it changed.</summary>
    private bool Tree(JsonElement el, string path, DiagnosticBag bag, out Node? now)
    {
        now = null;
        if (!el.TryGetProperty("op", out var op) || op.ValueKind != JsonValueKind.String) return false;
        var reader = new AstReader(new DiagnosticBag());
        Node? read;
        if (StatementOps.Contains(op.GetString()!))
        {
            using var one = JsonDocument.Parse("[" + el.GetRawText() + "]", SchemaUpgrade.Deep);
            read = reader.ReadScriptSlot(one.RootElement, path, out _)?[0];
        }
        else read = reader.ReadExprSlot(el, path, out _, allowLambda: true);
        if (read is null) return false;
        _log!.Clear();
        var respelled = Rule(read, m => bag.Error(path, m));
        if (_log.Count > 0) now = respelled;
        return true;
    }

    /// <summary>A JSON string: when it is rule text that calls an old built-in, the same text with those calls respelled.</summary>
    private string Text(string text, string path, DiagnosticBag bag)
    {
        if (!Mentions(text)) return text;
        void Error(string m) => bag.Error(path, m);
        _log!.Clear();
        string whole;
        if (TextParser.ParseScript(text).Value is { } script) whole = TextPrinter.Script(Script(script, Error));
        else if (TextParser.ParseExpr(text).Value is { } expr) whole = TextPrinter.Expression(Rule(expr, Error));
        else return text;
        return _log.Count == 0 ? text : Splice(text) ?? whole;
    }

    /// <summary>
    /// The author's text with only the old calls replaced, so comments and layout stay. A call that only changed its name has the
    /// name replaced; any other is printed afresh from its name to its closing bracket (what was laid out inside is lost). Null
    /// when a call cannot be found in the text: the caller then prints the whole rule.
    /// </summary>
    private string? Splice(string text)
    {
        var edits = new List<(int Start, int End, string New, bool Whole)>();
        foreach (var (was, now) in _log!)
        {
            var name = was is CallExpr call ? call.Fn : ((DoStmt)was).Fn;
            var start = was.Offset;
            if (start < 0 || start + name.Length > text.Length || string.CompareOrdinal(text, start, name, 0, name.Length) != 0) return null;
            if (was is CallExpr old && now is CallExpr renamed && renamed.Args.Count == old.Args.Count)
                edits.Add((start, start + name.Length, renamed.Fn, false));
            else if (Close(text, start + name.Length) is var end && end < 0) return null;
            else
            {
                var printed = TextPrinter.Expression(now as Expr ?? new CallExpr(((DoStmt)now).Fn, ((DoStmt)now).Args));
                edits.Add((start, end, now is BinaryExpr && !Delimited(text, start, end) ? "(" + printed + ")" : printed, true));
            }
        }
        var sb = new StringBuilder(text);
        foreach (var edit in edits.Distinct().OrderByDescending(e => e.Start)) // "x.n += 1" reads its target twice: one edit, not two
            if (!edits.Any(o => o.Whole && o != edit && o.Start <= edit.Start && edit.End <= o.End))
                sb.Remove(edit.Start, edit.End - edit.Start).Insert(edit.Start, edit.New);
        return sb.ToString();
    }

    /// <summary>True when what stands between two places of a rule's text can be an operator expression without brackets of its own.</summary>
    private static bool Delimited(string text, int start, int end)
    {
        var before = text[..start].TrimEnd();
        var after = text[end..].TrimStart();
        bool Word(string s, string word, bool atEnd) => atEnd
            ? s.EndsWith(word, StringComparison.Ordinal) && (s.Length == word.Length || !char.IsLetterOrDigit(s[^(word.Length + 1)]))
            : s.StartsWith(word, StringComparison.Ordinal) && (s.Length == word.Length || !char.IsLetterOrDigit(s[word.Length]));
        var opens = before.Length == 0 || "(,;{[".Contains(before[^1]) || before.EndsWith("=>", StringComparison.Ordinal)
            || before.EndsWith("&&", StringComparison.Ordinal) || before.EndsWith("||", StringComparison.Ordinal) || Word(before, "and", true) || Word(before, "or", true)
            || (before[^1] == '=' && before.Length > 1 && !"=!<>+-".Contains(before[^2]));
        var closes = after.Length == 0 || "),;]}".Contains(after[0]) || after.StartsWith("&&", StringComparison.Ordinal) || after.StartsWith("||", StringComparison.Ordinal)
            || Word(after, "and", false) || Word(after, "or", false);
        return opens && closes;
    }

    /// <summary>The index just after the bracket that closes the one opening at (or after spaces from) <paramref name="at"/>; -1 when there is none.</summary>
    private static int Close(string text, int at)
    {
        while (at < text.Length && char.IsWhiteSpace(text[at])) at++;
        if (at >= text.Length || text[at] != '(') return -1;
        var depth = 0;
        for (var i = at; i < text.Length; i++)
        {
            var c = text[i];
            if (c == '"')
            {
                for (i++; i < text.Length && text[i] != '"'; i++)
                    if (text[i] == '\\') i++;
            }
            else if (c == '/' && i + 1 < text.Length && text[i + 1] == '/') i = text.IndexOf('\n', i) is var eol && eol < 0 ? text.Length : eol;
            else if (c is '(' or '[' or '{') depth++;
            else if (c is ')' or ']' or '}' && --depth == 0) return i + 1;
        }
        return -1;
    }
}
