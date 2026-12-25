using System.Text.Json;
using System.Text.Json.Nodes;
using Jint;

namespace Meepliton.Api.Services;

/// <summary>
/// What the editor will make of a game: the editor's own reader (the script bundled from the frontend into
/// editor-reader.js), run here, so an assistant hears what a person opening the game would see.
/// </summary>
public static class EditorReader
{
    private static readonly Lazy<Jint.Prepared<Acornima.Ast.Script>> Code = new(() =>
    {
        using var source = typeof(EditorReader).Assembly.GetManifestResourceStream("editor-reader.js")!;
        return Jint.Engine.PrepareScript(new StreamReader(source).ReadToEnd());
    });

    public static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(2);

    public static JsonNode Report(JsonElement content, CancellationToken ct = default)
    {
        try
        {
            // Runs on this thread and the limits are checked between statements (and inside a regular expression), so a stopped
            // script leaves nothing running behind it.
            var js = new Jint.Engine(o =>
            {
                o.TimeoutInterval(TimeLimit).LimitMemory(128_000_000).LimitRecursion(2000).CancellationToken(ct);
                o.Constraints.RegexTimeout = TimeSpan.FromSeconds(1);
            });
            js.Execute(Code.Value);
            js.SetValue("game", content.GetRawText());
            var report = JsonNode.Parse(js.Evaluate("editorReader.report(game)").AsString())!;
            foreach (var line in report["advanced"]!.AsArray()) line!["code"] = AsText(line["code"]);
            return report;
        }
        catch (Exception e) when (e is not OutOfMemoryException && !ct.IsCancellationRequested)
        {
            return new JsonObject { ["opens"] = null, ["why"] = "Could not check what the editor would show." };
        }
    }

    /// <summary>A rule the editor cannot say, as the assistant would write it; its tree where it has no text.</summary>
    private static string AsText(JsonNode? code)
    {
        var text = code?.ToJsonString() ?? "";
        try
        {
            var node = code?["when"] ?? code!;
            var script = node is JsonObject o && o["op"]?.GetValue<string>() is "var" or "assign" or "if" or "foreach" or "do";
            using var tree = JsonDocument.Parse(script ? $"[{node.ToJsonString()}]" : node.ToJsonString());
            text = Meepliton.Engine.GameEngine.FormatText(tree.RootElement, script ? "script" : "expr").Trim();
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException) { }
        return text.Length > 300 ? McpResultMapper.CutUtf8(text, 300) + "…" : text;
    }

    /// <summary>
    /// The editor keeps notes on a game beside it (<c>builder.studio</c>). Where a save through this connection changes what a note
    /// was made from, the note goes, and the editor reads it back from the new game instead of writing the old one over it.
    /// </summary>
    public static void DropStaleNotes(JsonObject next, JsonElement was)
    {
        if (next["builder"]?["studio"] is not JsonObject notes) return;
        var old = JsonNode.Parse(was.GetRawText())!;
        // A change that says its own notes keeps them.
        if (!JsonNode.DeepEquals(old["builder"], next["builder"])) return;
        bool Changed(Func<JsonNode, JsonNode?> part) => !JsonNode.DeepEquals(part(old), part(next));
        var kinds = (notes["kinds"] as JsonObject)?.Select(k => k.Value).OfType<JsonObject>().ToList() ?? [];
        if (Changed(d => d["view"]?["card"])) kinds.ForEach(k => k.Remove("look"));
        if (Changed(d => d["boards"])) kinds.ForEach(k => k.Remove("spaces"));
        if (Changed(d => d["actions"]) || Changed(d => d["rules"]) || Changed(d => d["procedures"]) || Changed(d => d["setup"])) notes.Remove("drafts");
        if (Changed(d => d["phases"])) notes.Remove("off");
    }
}
