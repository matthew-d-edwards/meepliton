using System.Reflection;

namespace Meepliton.Engine;

/// <summary>
/// Complete example games, written in the text rule syntax and embedded in the assembly.
/// Every <c>Examples/*.json</c> file is an example; its file name is its id.
/// </summary>
public static class ExampleDefinitions
{
    private const string Prefix = "Meepliton.Engine.Examples.";
    private const string Suffix = ".json";

    /// <summary>The example definitions as (id, JSON text) pairs, ordered by id.</summary>
    public static IReadOnlyList<(string Id, string Json)> All { get; } = LoadAll();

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
