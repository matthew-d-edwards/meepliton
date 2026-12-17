using System.Text.Json;

namespace Meepliton.Engine;

internal static partial class Normalizer
{
    /// <summary>Written only when the game has a <c>table</c>; every default (width, height, tabs) is filled in.</summary>
    private static void WriteTable(Utf8JsonWriter w, TableDef t)
    {
        w.WriteStartObject("table");
        w.WriteStartArray("areas");
        foreach (var a in t.Areas)
        {
            w.WriteStartObject();
            w.WriteString("show", a.Show);
            w.WriteNumber("col", a.Col);
            w.WriteNumber("row", a.Row);
            w.WriteNumber("w", a.W);
            w.WriteNumber("h", a.H);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        WriteNames(w, "phone", t.Phone);
        WriteNames(w, "playerPanel", t.PlayerPanel);
        if (t.Groups.Count > 0)
        {
            w.WriteStartArray("group");
            foreach (var g in t.Groups)
            {
                w.WriteStartObject();
                w.WriteString("id", g.Id);
                w.WriteString("label", g.Label);
                WriteNames(w, "show", g.Show);
                w.WriteBoolean("tabs", g.Tabs);
                w.WriteEndObject();
            }
            w.WriteEndArray();
        }
        w.WriteEndObject();
    }

    private static void WriteNames(Utf8JsonWriter w, string name, IReadOnlyList<string>? names)
    {
        if (names is null) return;
        w.WriteStartArray(name);
        foreach (var n in names) w.WriteStringValue(n);
        w.WriteEndArray();
    }
}
