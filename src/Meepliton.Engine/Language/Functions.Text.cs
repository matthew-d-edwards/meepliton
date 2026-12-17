namespace Meepliton.Engine;

/// <summary>Functions on text. Characters are counted as Unicode characters, not UTF-16 code units.</summary>
internal static partial class Functions
{
    private static List<FunctionSpec> TextFunctions()
    {
        const string text = "Text";
        return
        [
            new("length", text, "The number of characters in some text.", [E("text")],
                (_, a, _) => (long)Text(a[0], "length").EnumerateRunes().Count()),
            new("lower", text, "The text in lower case.", [E("text")],
                (_, a, _) => Text(a[0], "lower").ToLowerInvariant()),
            new("upper", text, "The text in upper case.", [E("text")],
                (_, a, _) => Text(a[0], "upper").ToUpperInvariant()),
            new("letters", text, "The characters of some text as a list of one-character texts.", [E("text")],
                (it, a, _) =>
                {
                    var s = Text(a[0], "letters");
                    it.Charge(s.Length);
                    return s.EnumerateRunes().Select(r => (object?)r.ToString()).ToList();
                }),
            new("join", text, "The items of a list written one after another with a separator between them.", [E("list"), E("separator")],
                (it, a, _) =>
                {
                    var items = it.AsList(a[0]);
                    it.Charge(items.Count);
                    return string.Join(Text(a[1], "join"), items.Select(Values.Str));
                }),
            new("startsWith", text, "True when the text begins with the given text.", [E("text"), E("start")],
                (_, a, _) => Text(a[0], "startsWith").StartsWith(Text(a[1], "startsWith"), StringComparison.Ordinal)),
            new("endsWith", text, "True when the text ends with the given text.", [E("text"), E("end")],
                (_, a, _) => Text(a[0], "endsWith").EndsWith(Text(a[1], "endsWith"), StringComparison.Ordinal)),
            new("containsText", text, "True when the text contains the given text somewhere.", [E("text"), E("part")],
                (_, a, _) => Text(a[0], "containsText").Contains(Text(a[1], "containsText"), StringComparison.Ordinal)),
        ];
    }

    private static string Text(object? v, string fn) =>
        v as string ?? throw new RuleException($"{fn}() needs text, not {Values.TypeName(v)}.");
}
