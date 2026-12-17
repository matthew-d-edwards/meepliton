using System.Reflection;

namespace Meepliton.Engine;

/// <summary>Complete example games, written in the text rule syntax and embedded in the assembly.</summary>
public static class ExampleDefinitions
{
    private static readonly string[] Ids = ["crazy-eights", "euchre"];

    /// <summary>The example definitions as (id, JSON text) pairs.</summary>
    public static IReadOnlyList<(string Id, string Json)> All { get; } = Ids.Select(Load).ToList();

    private static (string Id, string Json) Load(string id)
    {
        using var stream = typeof(ExampleDefinitions).Assembly.GetManifestResourceStream($"Meepliton.Engine.Examples.{id}.json")
            ?? throw new InvalidOperationException($"Missing embedded example '{id}'.");
        using var reader = new StreamReader(stream);
        return (id, reader.ReadToEnd());
    }
}
