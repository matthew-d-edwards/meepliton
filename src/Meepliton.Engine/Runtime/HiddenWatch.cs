namespace Meepliton.Engine;

/// <summary>
/// Notes whether the scripts of one move looked at something the acting player cannot see (format reference, 20.2 and 20.6): a
/// piece they could not see when the move began (its identity or one of its properties), or a variable they are not shown. A
/// value worked out from such a thing may end up anywhere the player can see it (a public variable, a log line, the words of a
/// question, or just which way an <c>if</c> went), so a move that looked cannot honestly be taken back, and a confirmation
/// cannot honestly say what the move will do. Lives on the working state while the move runs; never stored, never copied.
/// </summary>
/// <param name="actor">The player whose move it is.</param>
/// <param name="seen">The pieces that player could see when the move began.</param>
/// <param name="existed">The pieces there were when the move began; one made during the move is not a secret.</param>
internal sealed class HiddenWatch(string actor, HashSet<string> seen, IReadOnlyDictionary<string, ComponentDef> existed)
{
    public static HiddenWatch Start(GameModel model, GameState state, string actor) =>
        new(actor, HiddenIds.VisibleTo(model, state, actor), state.Components);

    /// <summary>True once a script has looked at something the player cannot see.</summary>
    public bool Read { get; private set; }

    /// <summary>A text a script came to hold: looking at a piece the player could not see is noted.</summary>
    public void Note(string value)
    {
        if (!seen.Contains(value) && existed.ContainsKey(value)) Read = true;
    }

    /// <summary>A list a function gave: holding pieces the player could not see is noted.</summary>
    public void Note(List<object?> values)
    {
        foreach (var value in values)
        {
            if (Read) return;
            if (value is string s) Note(s);
            else if (value is List<object?> inner) Note(inner);
        }
    }

    /// <summary>A value or a count was read: one the player is not shown is noted.</summary>
    /// <param name="owner">The player the thing that has it belongs to; null for a shared thing.</param>
    public void NoteValue(string visibility, string? owner)
    {
        if (!Sight.Shows(visibility, owner, actor)) Read = true;
    }
}
