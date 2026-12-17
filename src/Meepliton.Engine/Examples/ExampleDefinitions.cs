using System.Reflection;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Complete example games, written in the text rule syntax and embedded in the assembly.
/// Every <c>Examples/*.json</c> file is an example; its file name is its id.
/// </summary>
public static class ExampleDefinitions
{
    private const string Prefix = "Meepliton.Engine.Examples.";
    private const string Suffix = ".json";

    /// <summary>Every example definition as (id, JSON text) pairs, ordered by id: the games and the expansions.</summary>
    public static IReadOnlyList<(string Id, string Json)> All { get; } = LoadAll();

    /// <summary>The examples that can be played on their own.</summary>
    public static IReadOnlyList<(string Id, string Json)> Games { get; } = [.. All.Where(e => ExtendsOf(e.Json) is null)];

    /// <summary>The examples that extend another game, with the id of that game (the platform's id: <c>example-</c> and the file name).</summary>
    public static IReadOnlyList<(string Id, string Json, string BaseId)> Expansions { get; } =
        [.. All.Select(e => (e.Id, e.Json, Base: ExtendsOf(e.Json))).Where(e => e.Base is not null).Select(e => (e.Id, e.Json, e.Base!))];

    private static string? ExtendsOf(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.TryGetProperty("extends", out var e) && e.ValueKind == JsonValueKind.String ? e.GetString() : null;
    }

    private static List<(string Id, string Json)> LoadAll()
    {
        var assembly = typeof(ExampleDefinitions).Assembly;
        return assembly.GetManifestResourceNames()
            .Where(n => n.StartsWith(Prefix, StringComparison.Ordinal) && n.EndsWith(Suffix, StringComparison.Ordinal))
            .OrderBy(n => n, StringComparer.Ordinal)
            .Select(n => (n[Prefix.Length..^Suffix.Length], Read(assembly, n)))
            .ToList();
    }

    private static string Read(Assembly assembly, string resource)
    {
        using var stream = assembly.GetManifestResourceStream(resource)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
