namespace Meepliton.Engine;

/// <summary>Moving amounts of pieces by kind (format reference, 30.5).</summary>
internal static partial class Commands
{
    private static List<CommandSpec> AmountCommands()
    {
        return
        [
            new("moveAmounts", "Components",
                "Move the given amounts from one place to the top of another: for every kind in the map, that many pieces of the kind, the lowest in the place first. A piece's kind is its type, or the property named fourth, like moveAmounts(me.hand, bank, cost, \"kind\"). Nothing moves when the place holds too few of any kind: that is an error, so check with hasAmounts() in a requirement.",
                [E("from"), E("to"), E("amounts"), new ParamSpec("property", Optional: true)],
                (it, a) =>
                {
                    var from = Functions.AmountPlace(it, a[0], "moveAmounts");
                    var to = Zone(it, a[1], "moveAmounts").Key;
                    var wanted = Functions.AmountMap(a[2], "moveAmounts");
                    var prop = Functions.AmountProperty(a.Length > 3 ? a[3] : null, "moveAmounts");
                    var pieces = it.State.Zone(from);
                    it.Charge(pieces.Count + wanted.Count);
                    // Decide every piece first, so that either all of it moves or none does. The pieces are never held by the
                    // script as values: like a move of the top pieces, this moves without looking.
                    var left = wanted.Entries.ToDictionary(e => AmountDomain.KeyText(e.Key), e => (long)e.Value!);
                    var moving = new List<string>();
                    foreach (var id in pieces)
                    {
                        if (Functions.KindOf(it.Model, it.State, id, prop) is not { } kind || left.GetValueOrDefault(kind) <= 0) continue;
                        left[kind]--;
                        moving.Add(id);
                    }
                    if (left.Values.Any(n => n > 0)) throw new RuleException("moveAmounts(): the place does not hold those amounts.");
                    if (from == to) return;
                    foreach (var id in moving) it.State.Move(id, to);
                    if (moving.Count > 0) BoardGrowth.Around(it.State, it.Model, it.Limits, to);
                }),
        ];
    }
}
