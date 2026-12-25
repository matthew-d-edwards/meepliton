namespace Meepliton.Engine;

/// <summary>
/// How play has changed one board: spaces and links added, and ones taken away (format reference, 15.4). A board starts as
/// its definition says; the state keeps only these changes, so a table never needs to store the whole board.
/// </summary>
internal sealed class BoardEdits
{
    public List<SpaceDef> AddedSpaces { get; } = [];
    public List<LinkDef> AddedLinks { get; } = [];

    /// <summary>Ids of spaces from the definition that were removed, in the order it happened.</summary>
    public List<string> RemovedSpaces { get; } = [];

    /// <summary>Ids of links from the definition that were removed, in the order it happened.</summary>
    public List<string> RemovedLinks { get; } = [];

    public BoardEdits Clone()
    {
        var copy = new BoardEdits();
        copy.AddedSpaces.AddRange(AddedSpaces);
        copy.AddedLinks.AddRange(AddedLinks);
        copy.RemovedSpaces.AddRange(RemovedSpaces);
        copy.RemovedLinks.AddRange(RemovedLinks);
        return copy;
    }

    public bool IsEmpty => AddedSpaces.Count == 0 && AddedLinks.Count == 0 && RemovedSpaces.Count == 0 && RemovedLinks.Count == 0;
}

internal sealed partial class BoardDef
{
    /// <summary>The board as it is now: this one with the changes made in play applied. Ids that were removed may be added again.</summary>
    public BoardDef Edited(BoardEdits edits)
    {
        var goneSpaces = edits.RemovedSpaces.ToHashSet();
        var goneLinks = edits.RemovedLinks.ToHashSet();
        var spaces = Spaces.Where(s => !goneSpaces.Contains(s.Id)).Concat(edits.AddedSpaces).ToList();
        var links = Links.Where(l => !goneLinks.Contains(l.Id)).Concat(edits.AddedLinks).ToList();
        if (Generator is not { Grows: true } g || edits.AddedSpaces.Count == 0) return With(spaces, links, Owner);
        var (laid, aspect) = BoardGenerators.Relaid(g, spaces);
        return With(laid, links, Owner, aspect);
    }
}

/// <summary>
/// A board that grows (format reference, 39.2): a piece put on one of its cells makes every missing cell around that cell,
/// linked to the cells already there exactly as the generator would have linked them.
/// </summary>
internal static class BoardGrowth
{
    /// <summary>Grows the board of the place a piece was just put on, if it is a cell of one that grows. Stops quietly at the limits of 12.1.</summary>
    public static void Around(GameState state, GameModel model, EngineLimits limits, string key)
    {
        if (!model.HasGrowingBoards || state.PlaceOf(model, key) is not { Space: { } space, Board: { Generator: { Grows: true } g } board }) return;
        if (!space.Props.TryGetValue("row", out var r) || r is not long row || !space.Props.TryGetValue("col", out var c) || c is not long col) return;
        var missing = BoardGenerators.Around(g, row, col).Where(n => board.Cell(n.Row, n.Col) is null).ToList();
        if (missing.Count == 0) return;

        var made = new HashSet<(long, long)>();
        int spaces = board.Spaces.Count, links = board.Links.Count;
        int allSpaces = state.Boards(model).Sum(b => b.Spaces.Count), allLinks = state.Boards(model).Sum(b => b.Links.Count);
        // Asked for last: from here on the board as it was is no longer the board.
        var edits = state.EditBoard(board.Key);
        var linked = new HashSet<string>();
        foreach (var (_, nr, nc) in missing)
        {
            if (spaces >= limits.MaxSpacesPerBoard || allSpaces >= limits.MaxSpacesTotal) break;
            var cell = BoardGenerators.Cell(nr, nc, 50, 50, 6, 6, g.Kind == "hex" ? "hex" : "rect");
            edits.AddedSpaces.Add(cell);
            state.Zones[BoardDef.SpaceKey(board.Key, cell.Id)] = [];
            made.Add((nr, nc));
            spaces++;
            allSpaces++;
            foreach (var (kind, mr, mc) in BoardGenerators.Around(g, nr, nc))
            {
                if (board.Cell(mr, mc) is null && !made.Contains((mr, mc))) continue;
                // Out to the neighbour, and back from it by whichever of its directions leads here.
                var back = BoardGenerators.Around(g, mr, mc).First(x => x.Row == nr && x.Col == nc).Kind;
                foreach (var link in new[] { BoardGenerators.CellLink(nr, nc, mr, mc, kind), BoardGenerators.CellLink(mr, mc, nr, nc, back) })
                {
                    if (links >= limits.MaxLinksPerBoard || allLinks >= limits.MaxLinksTotal || board.LinkById.ContainsKey(link.Id) || !linked.Add(link.Id)) continue;
                    edits.AddedLinks.Add(link);
                    links++;
                    allLinks++;
                }
            }
        }
    }
}
