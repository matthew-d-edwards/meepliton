namespace Meepliton.Engine;

/// <summary>
/// What a changeable property may hold (format reference, 21.1): its type, its starting value and the limits that go with the type.
/// A property written the old way, as a bare starting value, is <c>any</c> and not <see cref="Declared"/>.
/// </summary>
/// <param name="Type">number, choice, toggle, text, player, piece, place, list or any.</param>
/// <param name="Initial">The starting value (a stored value: a place is its key).</param>
/// <param name="Values">choice only: the values it may take.</param>
/// <param name="Labels">choice only: a name to show for some values.</param>
/// <param name="MaxLength">text only: the most characters.</param>
/// <param name="Kind">piece only: the piece type (<c>units</c> or <c>units/knight</c>) it must be, or null for any piece.</param>
/// <param name="Of">list only: what each value is.</param>
/// <param name="MaxItems">list only: the most values it may hold.</param>
/// <param name="Declared">False for a property written the old way.</param>
internal sealed record PropertyDecl(
    string Name, string Type, object? Initial, long? Min = null, long? Max = null, long? Step = null, bool Clamp = false,
    IReadOnlyList<object?>? Values = null, IReadOnlyList<(object? Value, string Label)>? Labels = null, int? MaxLength = null,
    string? Kind = null, PropertyDecl? Of = null, int? MaxItems = null, bool Declared = false)
{
    public static readonly string[] Types = ["number", "choice", "toggle", "text", "player", "piece", "place", "list", "any"];

    public const int DefaultMaxLength = 200;
    public const int MaxTextLength = 1000;
    public const int MaxChoices = 50;
    public const int MaxListItems = 1000;

    /// <summary>A property written the old way: any value, starting as <paramref name="initial"/>.</summary>
    public static PropertyDecl Plain(string name, object? initial) => new(name, "any", initial);

    public bool IsAny => Type == "any";

    /// <summary>True when the stored value is a place's key (so it must be turned back into the place when read).</summary>
    public bool HoldsPlaces => Type == "place" || Of is { Type: "place" };

    /// <summary>True when the value is a piece id, or a list of them (so a viewer who may not see the piece must not be told its id).</summary>
    public bool HoldsPieces => Type == "piece" || Of is { Type: "piece" };

    /// <summary>The starting value when none is written (21.4).</summary>
    public static object? DefaultInitial(PropertyDecl d) => d.Type switch
    {
        "number" => d.Pin(d.Min ?? 0),
        "choice" => d.Values is { Count: > 0 } v ? v[0] : null,
        "toggle" => false,
        "text" => "",
        "list" => new List<object?>(),
        _ => null,
    };

    /// <summary>Pins a number into the range.</summary>
    public long Pin(long n)
    {
        if (Min is { } lo && n < lo) n = lo;
        if (Max is { } hi && n > hi) n = hi;
        return n;
    }

    /// <summary>The label for a value of a choice, or null.</summary>
    public string? LabelOf(object? value)
    {
        if (Labels is null) return null;
        foreach (var (v, label) in Labels) if (Values_Equal(v, value)) return label;
        return null;
    }

    public static bool Values_Equal(object? a, object? b) => a switch
    {
        null => b is null,
        string s => b is string t && s == t,
        long l => b is long m && l == m,
        bool x => b is bool y && x == y,
        _ => false,
    };

    /// <summary>The text of a value as it appears in messages.</summary>
    public static string Show(object? v) => v switch
    {
        null => "nothing",
        string s => "\"" + s + "\"",
        bool b => b ? "true" : "false",
        System.Collections.IList => "a list",
        _ => Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) ?? "",
    };

    /// <summary>What a value must be, in plain words (used after "it must be").</summary>
    public string Expectation() => Type switch
    {
        "number" => "a whole number" + Range(),
        "choice" => "one of " + string.Join(", ", (Values ?? []).Select(PlainText)),
        "toggle" => "true or false",
        "text" => $"text of at most {MaxLength ?? DefaultMaxLength} characters",
        "player" => "a player",
        "piece" => Kind is null ? "a piece" : $"a piece of type {Kind}",
        "place" => "a place",
        "list" => "a list" + (MaxItems is { } m ? $" of at most {m} values" : ""),
        _ => "any value",
    };

    private static string PlainText(object? v) => v is string s ? s : Show(v);

    private string Range() => (Min, Max) switch
    {
        ({ } lo, { } hi) => $" from {lo} to {hi}",
        ({ } lo, null) => $" of {lo} or more",
        (null, { } hi) => $" of {hi} or less",
        _ => "",
    };

    /// <summary>
    /// Why <paramref name="v"/> cannot be stored as this property, or null when it can. Covers what can be checked without the
    /// game (type, range, choice, length). A pin of a number into its range, when <see cref="Clamp"/>, is the caller's job.
    /// A player, piece or place is accepted as text here; whether it exists is checked at run time.
    /// </summary>
    public string? Problem(object? v)
    {
        if (IsAny) return null;
        if (v is null) return Initial is null ? null : $"'{Name}' cannot be empty.";
        switch (Type)
        {
            case "number":
                if (v is not long n) return $"'{Name}' must be {Expectation()}, not {Show(v)}.";
                if ((Min is { } lo && n < lo) || (Max is { } hi && n > hi)) return $"'{Name}' must be {Expectation()}, not {n}.";
                if (Step is { } st && st > 1 && (n - (Min ?? 0)) % st != 0)
                    return $"'{Name}' must go up in steps of {st}{(Min is { } m ? $" from {m}" : "")}, not {n}.";
                return null;
            case "choice":
                return Values!.Any(x => Values_Equal(x, v)) ? null : $"'{Name}' cannot be {Show(v)}: it must be {Expectation()}.";
            case "toggle":
                return v is bool ? null : $"'{Name}' must be true or false.";
            case "text":
                if (v is not string s) return $"'{Name}' must be text.";
                return s.Length <= (MaxLength ?? DefaultMaxLength) ? null : $"'{Name}' can be at most {MaxLength ?? DefaultMaxLength} characters.";
            case "player":
            case "piece":
            case "place":
                return v is string ? null : $"'{Name}' must be {Expectation()}.";
            case "list":
                if (v is not System.Collections.IList list) return $"'{Name}' must be a list.";
                if (MaxItems is { } max && list.Count > max) return $"'{Name}' can hold at most {max} values.";
                foreach (var item in list)
                {
                    if (item is null) return $"'{Name}' cannot hold empty values.";
                    if (Of!.Problem(item) is { } inner) return $"'{Name}' has a value that does not fit: {inner}";
                }
                return null;
        }
        return null;
    }
}
