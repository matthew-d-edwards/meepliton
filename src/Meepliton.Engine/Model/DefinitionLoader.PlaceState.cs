using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Changeable values on places (format reference, 21.1): zones, and the spaces of a board.</summary>
internal sealed partial class DefinitionLoader
{
    /// <summary>
    /// A zone's or a board's <c>state</c>: the values its places can have. For a zone it is every copy of it (one per player for a
    /// player zone); for a board it is every space of that board.
    /// </summary>
    private List<PropertyDecl> LoadPlaceState(JsonElement el, string path) =>
        LoadStateDecls(el, path, name => name is "id" or "label" or "kind" or "state"
            ? $"'{name}' is a built-in property of places and cannot be a changeable value." : null);

    /// <summary>A space's <c>state</c>: starting values for the board's declared changeable values; null when it gives none.</summary>
    private Dictionary<string, object?>? LoadSpaceState(JsonElement el, string path, IReadOnlyList<PropertyDecl> decls)
    {
        if (!el.TryGetProperty("state", out var st) || st.ValueKind == JsonValueKind.Null) return null;
        if (st.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "state"), "'state' must be an object of starting values.");
            return null;
        }
        var starts = new Dictionary<string, object?>();
        foreach (var prop in st.EnumerateObject())
        {
            var spath = Join(path, "state." + prop.Name);
            var decl = decls.FirstOrDefault(d => d.Name == prop.Name);
            if (decl is null)
            {
                _bag.Error(spath, $"'state' on a space gives starting values for the board's declared state; '{prop.Name}' is not declared under the board's 'state'.");
                continue;
            }
            var value = Initial(prop.Value, spath);
            if (InitialProblem(decl, value) is not null)
            {
                _bag.Error(spath, $"The starting value {PropertyDecl.Show(value)} is not allowed for '{prop.Name}': it must be {decl.Expectation()}.");
                continue;
            }
            starts[prop.Name] = value;
        }
        return starts.Count == 0 ? null : starts;
    }
}
