using System.Globalization;

namespace Meepliton.Engine;

/// <summary>WCAG contrast checks for theme colours.</summary>
internal static class Contrast
{
    public const double MinimumRatio = 4.5;

    private static readonly (string Foreground, string Background)[] Pairs =
        [("text", "background"), ("text", "surface"), ("cardText", "cardFace")];

    /// <summary>Warns for every foreground/background pair of the theme where both colours are set and the ratio is too low.</summary>
    public static void Check(IReadOnlyList<(string Key, string Value)> theme, DiagnosticBag bag)
    {
        string? Get(string key) => theme.FirstOrDefault(t => t.Key == key).Value;
        foreach (var (fg, bg) in Pairs)
        {
            if (Get(fg) is not { } f || Get(bg) is not { } b) continue;
            var ratio = Ratio(f, b);
            if (ratio < MinimumRatio)
                bag.Warning($"style.theme.{fg}",
                    $"'{fg}' ({f}) on '{bg}' ({b}) has a contrast ratio of {ratio:0.0}:1; at least {MinimumRatio:0.0}:1 is needed to be easy to read.");
        }
    }

    public static double Ratio(string hexA, string hexB)
    {
        var (a, b) = (Luminance(hexA), Luminance(hexB));
        return (Math.Max(a, b) + 0.05) / (Math.Min(a, b) + 0.05);
    }

    private static double Luminance(string hex)
    {
        var h = hex[1..];
        if (h.Length == 3) h = string.Concat(h.Select(c => new string(c, 2)));
        double Channel(int i)
        {
            var v = int.Parse(h.AsSpan(i * 2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture) / 255.0;
            return v <= 0.03928 ? v / 12.92 : Math.Pow((v + 0.055) / 1.055, 2.4);
        }
        return 0.2126 * Channel(0) + 0.7152 * Channel(1) + 0.0722 * Channel(2);
    }
}
