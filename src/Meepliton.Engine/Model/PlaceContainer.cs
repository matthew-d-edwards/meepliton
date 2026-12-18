namespace Meepliton.Engine;

/// <summary>
/// Something that holds places (format reference, 32.2): a zone is a container with one place, a board is a container with a
/// place for each space and each link that takes pieces. Every container has the same two settings, whose it is and who sees
/// into it, and everything that asks either question asks it here. (The third kind of place, the one on a piece, has no
/// declaration: it belongs to its piece and is seen as the place its outermost piece is in.)
/// </summary>
/// <param name="perPlayer">Whose: false for one copy everybody shares, true for a copy for each player.</param>
/// <param name="visibility">Who sees the pieces in it: "public", "owner" (per-player only), "hidden" or "top".</param>
/// <param name="live">True when pieces here are in play: their rules and modifiers count (15.2).</param>
/// <param name="display">"pieces", "count" or "none" (18.1); how the client draws it, never who may see it.</param>
/// <param name="vars">The values its places have, in declared order (33.1). A board's say whether they are on a space or a link.</param>
/// <param name="countVisibility">Who is told how many pieces each place holds (<c>counts</c>): "public", "owner" (per-player only) or "hidden".</param>
internal abstract class PlaceContainer(
    string id, string label, bool perPlayer, string visibility, bool live, string display, IReadOnlyList<VarDef>? vars,
    string countVisibility = "public")
{
    public const string Shared = "shared", Player = "player";

    public string Id { get; } = id;
    public string Label { get; } = label;
    public bool PerPlayer { get; } = perPlayer;
    public string Visibility { get; } = visibility;
    public bool Live { get; } = live;
    public string Display { get; } = display;
    public IReadOnlyList<VarDef> Vars { get; } = vars ?? [];
    public string CountVisibility { get; } = countVisibility;

    /// <summary>The key of the container itself: its id, or <c>id|player</c> for one player's copy.</summary>
    public static string KeyOf(string id, string? owner) => owner is null ? id : id + "|" + owner;
}

/// <summary>The one rule for who sees what, used for every container and every value.</summary>
internal static class Sight
{
    /// <summary>
    /// True when <paramref name="viewer"/> is shown a thing with this visibility that belongs to <paramref name="owner"/> (null
    /// for a shared thing). <paramref name="top"/> says whether a piece is the top one of its place; a whole place, or a value,
    /// counts as on top.
    /// </summary>
    public static bool Shows(string visibility, string? owner, string viewer, bool top = true) => visibility switch
    {
        "public" => true,
        "top" => top,
        "owner" => owner == viewer,
        _ => false,
    };

    /// <summary>
    /// The same answer for one piece, after the exception <c>hide</c> and <c>reveal</c> made for it in play (forgotten when it
    /// moves): hidden from everybody, or shown to the players named whatever the setting says. A value on a piece is asked the same way.
    /// </summary>
    public static bool Shows(bool bySetting, PieceInfo? own, string viewer) =>
        own is not { Hidden: true } && (bySetting || own?.Reveal.Contains(viewer) == true);
}
