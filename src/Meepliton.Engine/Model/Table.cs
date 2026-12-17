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
    /// <summary>The built-in areas: the phase and shared values, the viewer's panel, everyone else, the log and the action bar.</summary>
    public static readonly string[] BuiltIns = ["status", "me", "players", "log", "actions"];

    public const int Columns = 12;
    public const int MaxRow = 60;
    public const int MaxHeight = 24;
}
