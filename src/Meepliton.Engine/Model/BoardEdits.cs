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
        return new BoardDef(Id, Label, Aspect, DrawLinks, LinkPlaces, Generator, HandSpaces, HandLinks, spaces, links, Live, Look, Display, StateDecls, LinkStateDecls)
            { OffSpaces = OffSpaces, OffLinks = OffLinks };
    }
}
