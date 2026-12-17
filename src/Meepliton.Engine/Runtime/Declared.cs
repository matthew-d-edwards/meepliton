namespace Meepliton.Engine;

/// <summary>Checks values written to declared properties and turns stored values back into what rules see (format reference, 21.1).</summary>
internal static class Declared
{
    /// <summary>
    /// The form to store for <paramref name="value"/> as <paramref name="d"/>, or a <see cref="RuleException"/> saying why it cannot be.
    /// A place (or a list of places) is stored as its key. A property written the old way takes anything storable.
    /// </summary>
    public static object? Accept(PropertyDecl d, object? value, GameState state, GameModel model)
    {
        if (d.IsAny) return value;
        if (value is null)
        {
            if (d.Initial is null) return null;
            throw new RuleException(d.Problem(null)!);
        }
        switch (d.Type)
        {
            case "number":
                if (d.Clamp && value is long n) value = d.Pin(n);
                break;
            case "player":
                if (value is not string player || !state.PlayerById.ContainsKey(player)) throw new RuleException($"'{d.Name}' must be a player.");
                return value;
            case "piece":
                if (value is not string piece || !state.Components.TryGetValue(piece, out var component) || !IsOfKind(d.Kind, component))
                    throw new RuleException($"'{d.Name}' must be {d.Expectation()}.");
                return value;
            case "place":
                return value switch
                {
                    ZoneRef z => z.Key,
                    LinkRef l => l.Key,
                    _ => throw new RuleException($"'{d.Name}' must be a place."),
                };
            case "list":
                if (value is not List<object?> list) throw new RuleException($"'{d.Name}' must be a list.");
                if (d.MaxItems is { } max && list.Count > max) throw new RuleException($"'{d.Name}' can hold at most {max} values.");
                var stored = new List<object?>(list.Count);
                foreach (var item in list)
                {
                    if (item is null) throw new RuleException($"'{d.Name}' cannot hold empty values.");
                    try
                    {
                        stored.Add(Accept(d.Of!, item, state, model));
                    }
                    catch (RuleException e) when (e is not RuleLimitException)
                    {
                        throw new RuleException($"'{d.Name}' has a value that does not fit: {e.Message}");
                    }
                }
                return stored;
        }
        if (d.Problem(value) is { } problem) throw new RuleException(problem);
        return value;
    }

    private static bool IsOfKind(string? kind, ComponentDef piece)
    {
        if (kind is null) return true;
        var slash = kind.IndexOf('/');
        return slash < 0 ? piece.Set == kind : piece.Set == kind[..slash] && piece.Item == kind[(slash + 1)..];
    }

    /// <summary>What rules see for a stored value: a place's key becomes the place.</summary>
    public static object? Read(PropertyDecl d, object? stored, GameState state, GameModel model)
    {
        if (stored is null) return null;
        if (d.Type == "place" && stored is string key) return PlaceFromKey(model, state, key);
        if (d.Type == "list" && d.Of is { Type: "place" } && stored is List<object?> keys)
            return keys.Select(k => k is string s ? PlaceFromKey(model, state, s) : k).ToList();
        return stored;
    }

    /// <summary>The place a stored key names; nothing (null) when it names a space or link a rule has since removed.</summary>
    private static object? PlaceFromKey(GameModel model, GameState state, string key)
    {
        var at = key.IndexOf('@');
        if (at > 0 && model.BoardById.ContainsKey(key[..at]) && state.PlaceOf(model, key) is null) return null;
        return Values.FromKey(model, state, key);
    }
}
