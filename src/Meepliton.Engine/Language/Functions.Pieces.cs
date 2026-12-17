namespace Meepliton.Engine;

/// <summary>Functions that read the abilities, modifiers and holders of pieces (format reference, 15.2).</summary>
internal static partial class Functions
{
    private static ParamSpec V(string name) => new(name, Optional: true, Variadic: true);

    private static List<FunctionSpec> PieceFunctions()
    {
        const string pieces = "Pieces";
        return
        [
            new("ask", pieces, "Reads an expression ability of a piece, such as its worth. Extra values are passed in as 'args'. A piece without that ability gives nothing.",
                [E("piece"), E("ability"), V("args")],
                (it, a, _) => it.AskAbility(PieceId(a[0], "ask"), AbilityName(a[1], "ask"), [.. a.Skip(2)])),
            new("modified", pieces, "Passes a value through the modifier of that name on every piece in play, in the order they entered play, and gives the result. The optional third value is 'subject' inside the modifier.",
                [E("name"), E("value"), O("subject")],
                (it, a, _) => it.Modify(AbilityName(a[0], "modified"), a[1], a.Length > 2 ? a[2] : null)),
            new("holderPlayer", pieces, "The player whose place a piece is in (looking through whatever it is stacked on), or nothing for a shared place.",
                [E("piece")],
                (it, a, _) =>
                {
                    var id = PieceId(a[0], "holderPlayer");
                    var key = it.State.Location[id];
                    while (GameState.IsOnKey(key)) key = it.State.Location[key[GameState.OnPrefix.Length..]];
                    return SplitKey(key).Player;
                }),
        ];
    }

    private static string PieceId(object? v, string fn) =>
        v is string id ? id : throw new RuleException($"{fn}() needs a piece, not {Values.TypeName(v)}.");

    private static string AbilityName(object? v, string fn) =>
        v is string name ? name : throw new RuleException($"{fn}() needs a name in quotes, not {Values.TypeName(v)}.");
}
