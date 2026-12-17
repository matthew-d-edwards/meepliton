namespace Meepliton.Engine;

/// <summary>The built-in commands (statements): catalog entries and their implementations in one place.</summary>
internal static class Commands
{
    public static readonly IReadOnlyDictionary<string, CommandSpec> ByName;
    public static readonly IReadOnlyList<CommandSpec> All;

    private static ParamSpec E(string name) => new(name);

    static Commands()
    {
        const string components = "Components", flow = "Flow";
        List<CommandSpec> all =
        [
            new("move", components, "Move a component to the top of a zone.", [E("component"), E("zone")],
                (it, a) => it.State.Move(Component(it, a[0], "move"), Zone(it, a[1], "move").Key)),
            new("moveToBottom", components, "Move a component to the bottom of a zone.", [E("component"), E("zone")],
                (it, a) => it.State.Move(Component(it, a[0], "moveToBottom"), Zone(it, a[1], "moveToBottom").Key, toBottom: true)),
            new("moveTop", components, "Move up to n components, one at a time, from the top of one zone to the top of another.",
                [E("from"), E("to"), E("n")],
                (it, a) =>
                {
                    var from = it.State.Zones[Zone(it, a[0], "moveTop").Key];
                    var to = Zone(it, a[1], "moveTop").Key;
                    var n = a[2] as long? ?? throw new RuleException("moveTop() needs a number of components.");
                    var moves = (int)Math.Clamp(Math.Min(n, from.Count), 0, int.MaxValue);
                    it.Charge(moves);
                    for (var i = 0; i < moves; i++) it.State.Move(from[^1], to);
                }),
            new("moveAll", components, "Move every component from one zone to the top of another, keeping their order.",
                [E("from"), E("to")],
                (it, a) =>
                {
                    var from = Zone(it, a[0], "moveAll").Key;
                    var to = Zone(it, a[1], "moveAll").Key;
                    if (from == to) return;
                    var moving = it.State.Zones[from].ToArray();
                    it.Charge(moving.Length);
                    foreach (var c in moving) it.State.Move(c, to);
                }),
            new("shuffle", components, "Shuffle a zone using the game's seeded random generator.", [E("zone")],
                (it, a) =>
                {
                    var cards = it.State.Zones[Zone(it, a[0], "shuffle").Key];
                    it.Charge(cards.Count);
                    it.State.Shuffle(cards);
                }),
            new("goto", flow, "Switch to another phase once the current script finishes; that phase's onEnter then runs.",
                [E("phase")],
                (it, a) =>
                {
                    if (a[0] is not string id || !it.Model.PhaseById.ContainsKey(id))
                        throw new RuleException($"goto(): there is no phase '{Values.Str(a[0])}'.");
                    it.State.PendingGoto = id;
                }),
            new("log", flow, "Add a line to the public game log (the last 50 are kept).", [E("text")],
                (it, a) => it.State.AddLog(Values.Str(a[0]))),
            new("endGame", flow, "End the game. The winners are a list of players; an empty list is a draw.", [E("winners")],
                (it, a) =>
                {
                    if (a[0] is not List<object?> list) throw new RuleException("endGame() needs a list of winners, such as [me].");
                    var winners = new List<string>();
                    foreach (var w in list)
                    {
                        if (w is not string id || !it.State.PlayerById.ContainsKey(id))
                            throw new RuleException("endGame(): every winner must be a player.");
                        if (!winners.Contains(id)) winners.Add(id);
                    }
                    it.State.Winners = winners;
                    it.State.PendingGoto = null;
                }),
        ];

        All = all;
        ByName = all.ToDictionary(c => c.Name);
    }

    private static string Component(Interpreter it, object? v, string cmd) =>
        v is string id && it.State.Location.ContainsKey(id)
            ? id
            : throw new RuleException($"{cmd}() needs a component, not {Values.TypeName(v)}.");

    /// <summary>A zone or space, or a link that is a place (so pieces can be put on connections).</summary>
    private static ZoneRef Zone(Interpreter it, object? v, string cmd) => v switch
    {
        ZoneRef z => z,
        LinkRef l when it.State.Zones.ContainsKey(l.Key) => new ZoneRef(l.Key),
        LinkRef => throw new RuleException($"{cmd}(): that link is not a place (set linkPlaces on the board, or place: true on the link)."),
        _ => throw new RuleException($"{cmd}() needs a zone, not {Values.TypeName(v)}."),
    };
}
