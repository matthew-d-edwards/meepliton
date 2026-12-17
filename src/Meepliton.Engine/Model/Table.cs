namespace Meepliton.Engine;

/// <summary>One thing placed on the 12-column grid. <c>Show</c> names a shared zone, a board, a group or a built-in area.</summary>
internal sealed record TableArea(string Show, int Col, int Row, int W, int H);

/// <summary>Several things drawn in one area, as tabs or stacked.</summary>
internal sealed record TableGroup(string Id, string Label, IReadOnlyList<string> Show, bool Tabs);

/// <summary>The designer's arrangement of the table (format reference, section 18). Presentation only: it never changes a rule.</summary>
/// <param name="Phone">Top-to-bottom order below 700 px, or null to derive it from the areas.</param>
/// <param name="PlayerPanel">Order of values and zones inside each player's panel, or null for definition order.</param>
internal sealed record TableDef(
    IReadOnlyList<TableArea> Areas, IReadOnlyList<string>? Phone, IReadOnlyList<string>? PlayerPanel, IReadOnlyList<TableGroup> Groups)
{
    /// <summary>The free table (section 23): null when the definition has no <c>widgets</c> key, a list (possibly empty) when it has.</summary>
    public IReadOnlyList<TableWidget>? Widgets { get; init; }

    /// <summary>The built-in areas: the phase and shared values, the viewer's panel, everyone else, the log and the action bar.</summary>
    public static readonly string[] BuiltIns = ["status", "me", "players", "log", "actions"];

    public const int Columns = 12;
    public const int MaxRow = 60;
    public const int MaxHeight = 24;
}

/// <summary>A rectangle on a widget grid, in whole cells, 1-based. Normalized: always inside the grid it belongs to.</summary>
internal sealed record WidgetRect(int X, int Y, int W, int H);

/// <summary>Where a widget sits in one layout: a rectangle, or hidden there.</summary>
internal sealed record WidgetPlace(WidgetRect? Rect)
{
    public bool Hidden => Rect is null;
    public static readonly WidgetPlace Hide = new((WidgetRect?)null);
}

/// <summary>
/// One rectangle of the free table (format reference, section 23). Presentation only: never read by rules, state or
/// legal actions. Everything optional stays null when the definition did not write it; the renderer owns the defaults.
/// </summary>
/// <remarks>
/// <c>Label</c> is null when not written and <c>NoLabel</c> is <c>"label": false</c>. A null <c>Wide</c> or <c>Phone</c> is
/// placed by the renderer's new-widget rule.
/// </remarks>
internal sealed record TableWidget(string Id, string Type)
{
    public string? Of { get; init; }
    public string? Seat { get; init; }
    public string? Label { get; init; }
    public bool NoLabel { get; init; }
    public string? Frame { get; init; }
    public string? Fit { get; init; }
    public string? Layer { get; init; }
    public WidgetPlace? Wide { get; init; }
    public WidgetPlace? Phone { get; init; }
    public IReadOnlyList<string>? Show { get; init; }
    public bool? Status { get; init; }
    public string? Text { get; init; }
    public string? Image { get; init; }
    public string? Alt { get; init; }

    public static readonly string[] Types =
        ["board", "zone", "tabs", "me", "players", "value", "values", "turn", "title", "clock", "log", "actions", "button", "text", "picture"];

    public const int WideColumns = 24;
    public const int PhoneColumns = 8;
    public const int MaxWideRow = 400;
    public const int MaxPhoneRow = 600;
    public const int MaxHeight = 80;
}
