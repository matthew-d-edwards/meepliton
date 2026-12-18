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

    /// <summary>
    /// A board's <c>linkState</c>: the values each of its links can have (format reference, 25). Declared exactly like <c>state</c>.
    /// A name may not be used for both the spaces and the links of one board, so <c>board.name</c> always means one thing.
    /// </summary>
    private List<PropertyDecl> LoadLinkState(JsonElement board, string path, IReadOnlyList<PropertyDecl> spaceDecls)
        => LoadStateDecls(board, path, name =>
            name is "id" or "label" or "kind" or "state" ? $"'{name}' is a built-in property of links and cannot be a changeable value."
            : spaceDecls.Any(d => d.Name == name) ? $"'{name}' is declared under both 'state' and 'linkState' of this board; give the link value another name."
            : null, "linkState");

    /// <summary>A space's or link's <c>state</c>: starting values for the board's declared changeable values; null when it gives none.</summary>
    private Dictionary<string, object?>? LoadSpaceState(JsonElement el, string path, IReadOnlyList<PropertyDecl> decls, string what = "space", string where = "state")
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
                _bag.Error(spath, $"'state' on a {what} gives starting values for the board's declared values; '{prop.Name}' is not declared under the board's '{where}'.");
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
