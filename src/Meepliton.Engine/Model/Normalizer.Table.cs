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
        if (t.Widgets is not null) WriteWidgets(w, t.Widgets, null);
        w.WriteEndObject();
    }

    /// <summary>
    /// The widgets exactly as loaded, no defaults filled. The normalized definition keeps <c>image</c> as the asset name; the
    /// player view passes <paramref name="resolveImage"/> to send it as the asset reference every other view image uses.
    /// </summary>
    internal static void WriteWidgets(Utf8JsonWriter w, IReadOnlyList<TableWidget> widgets, Func<string, ImageRef?>? resolveImage)
    {
        w.WriteStartArray("widgets");
        foreach (var x in widgets)
        {
            w.WriteStartObject();
            w.WriteString("id", x.Id);
            w.WriteString("type", x.Type);
            if (x.Of is not null) w.WriteString("of", x.Of);
            if (x.Seat is not null) w.WriteString("seat", x.Seat);
            if (x.NoLabel) w.WriteBoolean("label", false);
            else if (x.Label is not null) w.WriteString("label", x.Label);
            if (x.Frame is not null) w.WriteString("frame", x.Frame);
            if (x.Fit is not null) w.WriteString("fit", x.Fit);
            if (x.Layer is not null) w.WriteString("layer", x.Layer);
            WritePlace(w, "wide", x.Wide);
            WritePlace(w, "phone", x.Phone);
            if (x.Show is not null) WriteNames(w, "show", x.Show);
            if (x.Status is { } status) w.WriteBoolean("status", status);
            if (x.Text is not null) w.WriteString("text", x.Text);
            if (x.Image is not null)
            {
                if (resolveImage is null) w.WriteString("image", x.Image);
                else if (resolveImage(x.Image) is { } image) image.Write(w, "image");
            }
            if (x.Alt is not null) w.WriteString("alt", x.Alt);
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    private static void WritePlace(Utf8JsonWriter w, string name, WidgetPlace? place)
    {
        if (place is null) return;
        if (place.Rect is not { } r) { w.WriteString(name, "hide"); return; }
        w.WriteStartObject(name);
        w.WriteNumber("x", r.X);
        w.WriteNumber("y", r.Y);
        w.WriteNumber("w", r.W);
        w.WriteNumber("h", r.H);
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
