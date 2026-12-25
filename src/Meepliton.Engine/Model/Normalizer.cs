using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Writes a model back out as a definition document with every text slot replaced by AST.</summary>
internal static partial class Normalizer
{
    public static byte[] Write(GameModel m)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var w = new Utf8JsonWriter(buffer))
        {
            w.WriteStartObject();
            w.WriteNumber("schemaVersion", FormatVersion.Current);

            w.WriteStartObject("meta");
            w.WriteString("name", m.Meta.Name);
            w.WriteString("description", m.Meta.Description);
            w.WriteNumber("minPlayers", m.Meta.MinPlayers);
            w.WriteNumber("maxPlayers", m.Meta.MaxPlayers);
            w.WriteString("teams", m.Meta.SeatParityTeams ? "seatParity" : "none");
            if (m.Meta.Undo != "none") w.WriteString("undo", m.Meta.Undo);
            if (m.Meta.Confirm != "none") w.WriteString("confirm", m.Meta.Confirm);
            w.WriteEndObject();

            WriteOptions(w, m.Options);

            if (m.Assets.Count > 0)
            {
                w.WriteStartArray("assets");
                foreach (var a in m.Assets)
                {
                    w.WriteStartObject();
                    w.WriteString("name", a.Name);
                    w.WriteString("id", a.Id);
                    if (a.Width > 0)
                    {
                        w.WriteNumber("width", a.Width);
                        w.WriteNumber("height", a.Height);
                    }
                    if (a.Sheet is { } sheet) WriteSheet(w, sheet);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            WriteStyle(w, m.Style);

            WriteComponents(w, m.ComponentSets);

            w.WriteStartArray("zones");
            foreach (var z in m.Zones)
            {
                w.WriteStartObject();
                w.WriteString("id", z.Id);
                w.WriteString("label", z.Label);
                w.WriteString("scope", z.PerPlayer ? "player" : "shared");
                w.WriteString("visibility", z.Visibility);
                w.WriteString("layout", z.Layout);
                if (z.Live) w.WriteBoolean("live", true);
                if (z.Display != "pieces") w.WriteString("display", z.Display);
                if (z.CountVisibility != "public") w.WriteString("counts", z.CountVisibility);
                WriteVars(w, z.Vars);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("boards");
            foreach (var b in m.Boards) WriteBoard(w, b);
            w.WriteEndArray();

            WriteVars(w, m.Vars, top: true);

            w.WriteStartArray("functions");
            foreach (var f in m.Functions)
            {
                w.WriteStartObject();
                w.WriteString("id", f.Id);
                w.WriteStartArray("params");
                foreach (var p in f.Params) w.WriteStringValue(p);
                w.WriteEndArray();
                w.WritePropertyName("body");
                AstWriter.WriteExpr(w, f.Body.Node);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("procedures");
            foreach (var pr in m.Procedures)
            {
                w.WriteStartObject();
                w.WriteString("id", pr.Id);
                w.WriteStartArray("params");
                foreach (var p in pr.Params) w.WriteStringValue(p);
                w.WriteEndArray();
                WriteScript(w, "body", pr.Body);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            if (m.Setup is not null) WriteScript(w, "setup", m.Setup);

            w.WriteStartArray("phases");
            foreach (var p in m.Phases)
            {
                w.WriteStartObject();
                w.WriteString("id", p.Id);
                w.WriteString("label", p.Label);
                w.WritePropertyName("active");
                AstWriter.WriteExpr(w, p.Active.Node);
                w.WriteString("mode", p.Simultaneous ? "simultaneous" : "turns");
                if (p.Prompt is not null) w.WriteString("prompt", p.Prompt);
                if (p.Rules.Count > 0)
                {
                    w.WriteStartArray("rules");
                    foreach (var r in p.Rules) WriteRule(w, r, onPhase: true);
                    w.WriteEndArray();
                }
                if (p.ResolveOrder is not null)
                {
                    w.WritePropertyName("resolveOrder");
                    AstWriter.WriteExpr(w, p.ResolveOrder.Node);
                }
                if (p.TimeLimit is not null)
                {
                    w.WritePropertyName("timeLimit");
                    AstWriter.WriteExpr(w, p.TimeLimit.Node);
                }
                if (p.Confirm is not null) w.WriteString("confirm", p.Confirm);
                if (p.EndTurn is { } endTurn) WriteEndTurn(w, endTurn);
                if (p.Side is { } side) WriteSide(w, side);
                w.WriteStartArray("actions");
                foreach (var a in p.Actions) w.WriteStringValue(a);
                w.WriteEndArray();
                w.WriteEndObject();
            }
            w.WriteEndArray();


            w.WriteStartArray("rules");
            foreach (var r in m.Rules) WriteRule(w, r);
            w.WriteEndArray();

            if (m.Score is not null)
            {
                w.WriteStartObject("result");
                w.WritePropertyName("score");
                AstWriter.WriteExpr(w, m.Score.Node);
                w.WriteEndObject();
            }

            w.WriteStartArray("actions");
            foreach (var a in m.Actions)
            {
                w.WriteStartObject();
                w.WriteString("id", a.Id);
                w.WriteString("label", a.Label);
                w.WriteStartArray("params");
                foreach (var p in a.Params)
                {
                    w.WriteStartObject();
                    w.WriteString("name", p.Name);
                    w.WriteString("label", p.Label);
                    WriteParamBody(w, p);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
                w.WriteStartArray("require");
                foreach (var r in a.Require)
                {
                    w.WriteStartObject();
                    w.WritePropertyName("when");
                    AstWriter.WriteExpr(w, r.When.Node);
                    w.WriteString("message", r.Message);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
                w.WritePropertyName("effect");
                AstWriter.WriteScript(w, a.Effect.Statements);
                if (a.Stale is not null) w.WriteString("stale", a.Stale);
                if (a.ConfirmAlways) w.WriteBoolean("confirm", true);
                else if (a.ConfirmText is not null)
                {
                    w.WritePropertyName("confirm");
                    AstWriter.WriteExpr(w, a.ConfirmText.Node);
                }
                else if (a.NoConfirm) w.WriteBoolean("confirm", false);
                if (a.NoUndo) w.WriteBoolean("undo", false);
                if (a.Input is { } input)
                {
                    w.WriteStartObject("input");
                    if (input.Drag is { } drag)
                    {
                        w.WriteStartObject("drag");
                        w.WriteString("piece", drag.Piece);
                        w.WriteString("to", drag.To);
                        w.WriteEndObject();
                    }
                    if (input.Key is not null) w.WriteString("key", input.Key);
                    if (input.Gesture is not null) w.WriteString("gesture", input.Gesture);
                    if (input.Button) w.WriteBoolean("button", true);
                    w.WriteEndObject();
                }
                w.WriteEndObject();
            }
            w.WriteEndArray();

            WritePrompts(w, m.Prompts);

            w.WriteStartObject("view");
            WriteLooks(w, "card", [("label", m.View.CardLabel), ("color", m.View.CardColor), ("image", m.View.CardImage),
                ("outline", m.View.CardOutline), ("aspect", m.View.CardAspect), ("rotation", m.View.CardRotation), ("shape", m.View.CardShape),
                ("parts", m.View.CardParts), ("partLabel", m.View.CardPartLabel), ("partImage", m.View.CardPartImage), ("detail", m.View.CardDetail),
                ("face", m.View.CardFace), ("back", m.View.CardBack), ("size", m.View.CardSize), ("mark", m.View.CardMark), ("backLabel", m.View.CardBackLabel)], m.View.Shows);
            WriteLooks(w, "link", [("color", m.View.LinkColor), ("label", m.View.LinkLabel)]);
            if (m.View.Status is not null) { w.WritePropertyName("status"); AstWriter.WriteExpr(w, m.View.Status.Node); }
            w.WriteEndObject();

            if (m.Table is { } table) WriteTable(w, table);

            w.WriteEndObject();
        }
        return buffer.WrittenSpan.ToArray();
    }

    /// <summary>
    /// The kind and slots of one parameter. A plain <c>pick</c> is written exactly as before the other kinds existed, and each
    /// older kind exactly as before walked orders and <c>amounts</c> did. Also used for the walked <c>order</c> and <c>amounts</c> of a prompt.
    /// </summary>
    private static void WriteParamBody(Utf8JsonWriter w, ActionParamDef p)
    {
        if (p.Kind != ParamKind.Pick) w.WriteString("kind", ActionParamDef.KindName(p.Kind));
        WriteParamSlots(w, p);
    }

    private static void WriteParamSlots(Utf8JsonWriter w, ActionParamDef p)
    {
        var counts = p.Kind is ParamKind.PickMany or ParamKind.Order or ParamKind.Number or ParamKind.Amounts;
        foreach (var (name, expr) in new[]
                 {
                     ("from", p.Kind is ParamKind.Number or ParamKind.Text ? null : p.From), ("start", p.Start),
                     ("min", counts ? p.Min : null), ("max", counts ? p.Max : null),
                     ("oneOf", p.Kind == ParamKind.Text ? p.OneOf : null),
                     ("via", p.Via), ("next", p.Next), ("stop", p.Stop), ("end", p.End),
                 })
        {
            if (expr is null) continue;
            w.WritePropertyName(name);
            AstWriter.WriteExpr(w, expr.Node);
        }
        if (p.Kind == ParamKind.Text) w.WriteNumber("maxLength", p.MaxLength);
        if (p.Revisit) w.WriteBoolean("revisit", true);
        if (p.EachMin is not null || p.EachMax is not null)
        {
            w.WriteStartObject("each");
            foreach (var (name, expr) in new[] { ("min", p.EachMin), ("max", p.EachMax) })
            {
                if (expr is null) continue;
                w.WritePropertyName(name);
                AstWriter.WriteExpr(w, expr.Node);
            }
            w.WriteEndObject();
        }
    }

    private static void WriteScript(Utf8JsonWriter w, string name, CompiledScript script)
    {
        w.WritePropertyName(name);
        AstWriter.WriteScript(w, script.Statements);
    }

    private static void WriteLooks(Utf8JsonWriter w, string group, (string Key, CompiledExpr? Expr)[] looks, IReadOnlyList<ShowDef>? shows = null)
    {
        if (looks.All(l => l.Expr is null) && shows is not { Count: > 0 }) return;
        w.WriteStartObject(group);
        foreach (var (key, expr) in looks)
        {
            if (expr is null) continue;
            w.WritePropertyName(key);
            AstWriter.WriteExpr(w, expr.Node);
        }
        if (shows is { Count: > 0 })
        {
            w.WriteStartArray("shows");
            foreach (var s in shows)
            {
                w.WriteStartObject();
                w.WriteString("at", s.At);
                w.WriteString("as", s.As);
                w.WritePropertyName("value");
                AstWriter.WriteExpr(w, s.Value.Node);
                if (s.Image is not null) { w.WritePropertyName("image"); AstWriter.WriteExpr(w, s.Image.Node); }
                w.WriteEndObject();
            }
            w.WriteEndArray();
        }
        w.WriteEndObject();
    }

    private static void WriteSheet(Utf8JsonWriter w, SheetDef sheet)
    {
        w.WriteStartObject("sheet");
        w.WriteNumber("cols", sheet.Cols);
        w.WriteNumber("rows", sheet.Rows);
        if (sheet.Gap != 0) w.WriteNumber("gap", sheet.Gap);
        if (sheet.Margin != 0) w.WriteNumber("margin", sheet.Margin);
        if (sheet.Names is { Count: > 0 })
        {
            w.WriteStartArray("names");
            foreach (var name in sheet.Names) w.WriteStringValue(name);
            w.WriteEndArray();
        }
        w.WriteEndObject();
    }

    private static void WriteStyle(Utf8JsonWriter w, StyleDef style)
    {
        if (style.Theme.Count == 0 && style.BackgroundImage is null && style.CardBackImage is null && style.Boards.Count == 0
            && style.IconList.Count == 0 && style.ZoneList.Count == 0 && style.Cover is null) return;
        w.WriteStartObject("style");
        if (style.Theme.Count > 0)
        {
            w.WriteStartObject("theme");
            foreach (var (key, value) in style.Theme) w.WriteString(key, value);
            w.WriteEndObject();
        }
        if (style.BackgroundImage is not null) w.WriteString("backgroundImage", style.BackgroundImage);
        if (style.CardBackImage is not null) w.WriteString("cardBackImage", style.CardBackImage);
        if (style.Cover is not null) w.WriteString("cover", style.Cover);
        if (style.IconList.Count > 0)
        {
            w.WriteStartObject("icons");
            foreach (var (word, image) in style.IconList) w.WriteString(word, image);
            w.WriteEndObject();
        }
        if (style.Boards.Count > 0)
        {
            w.WriteStartObject("boards");
            foreach (var (board, bs) in style.Boards)
            {
                w.WriteStartObject(board);
                if (bs.Image is not null) w.WriteString("image", bs.Image);
                w.WriteBoolean("showGrid", bs.ShowGrid);
                if (bs.Fit != "contain") w.WriteString("fit", bs.Fit);
                if (bs.ShowSpaces != "always") w.WriteString("showSpaces", bs.ShowSpaces);
                if (!bs.ShowLinks) w.WriteBoolean("showLinks", false);
                if (!bs.ShowLabels) w.WriteBoolean("showLabels", false);
                if (bs.Shape != "filled") w.WriteString("shape", bs.Shape);
                if (bs.LabelAt != "below") w.WriteString("labelAt", bs.LabelAt);
                if (bs.Area is { } area) { w.WriteStartArray("area"); foreach (var n in area) w.WriteNumberValue(n); w.WriteEndArray(); }
                if (!bs.Frame) w.WriteBoolean("frame", false);
                if (!bs.Title) w.WriteBoolean("title", false);
                w.WriteEndObject();
            }
            w.WriteEndObject();
        }
        if (style.ZoneList.Count > 0)
        {
            w.WriteStartObject("zones");
            foreach (var (zone, zs) in style.ZoneList)
            {
                w.WriteStartObject(zone);
                if (zs.Image is not null) w.WriteString("image", zs.Image);
                if (zs.Fit != "contain") w.WriteString("fit", zs.Fit);
                if (zs.Frame) w.WriteBoolean("frame", true);
                if (!zs.Title) w.WriteBoolean("title", false);
                w.WriteEndObject();
            }
            w.WriteEndObject();
        }
        w.WriteEndObject();
    }

    private static void WriteProps(Utf8JsonWriter w, IReadOnlyDictionary<string, object?> props)
    {
        if (props.Count == 0) return;
        w.WriteStartObject("props");
        foreach (var (key, value) in props)
        {
            w.WritePropertyName(key);
            WriteValue(w, value);
        }
        w.WriteEndObject();
    }

    /// <summary>Boards keep the generator and the hand-written spaces and links, never the expansion.</summary>
    private static void WriteBoard(Utf8JsonWriter w, BoardDef b)
    {
        w.WriteStartObject();
        w.WriteString("id", b.Id);
        w.WriteString("label", b.Label);
        w.WriteNumber("aspect", b.Aspect);
        w.WriteBoolean("drawLinks", b.DrawLinks);
        w.WriteBoolean("linkPlaces", b.LinkPlaces);
        if (!b.Directions.SequenceEqual(BoardGenerators.Ring(b.Generator)))
        {
            w.WriteStartArray("directions");
            foreach (var d in b.Directions) w.WriteStringValue(d);
            w.WriteEndArray();
        }
        if (b.PerPlayer) w.WriteString("scope", PlaceContainer.Player);
        if (b.Visibility != "public") w.WriteString("visibility", b.Visibility);
        if (b.Live) w.WriteBoolean("live", true);
        if (b.Display != "pieces") w.WriteString("display", b.Display);
        if (b.Generator is { } g)
        {
            w.WriteStartObject("generate");
            w.WriteString("kind", g.Kind);
            if (g.Kind == "track")
            {
                w.WriteNumber("count", g.Count);
                w.WriteBoolean("loop", g.Loop);
                if (g.PerRow > 0) w.WriteNumber("perRow", g.PerRow);
            }
            else
            {
                w.WriteNumber("rows", g.Rows);
                w.WriteNumber("cols", g.Cols);
                if (g.Kind == "grid") w.WriteBoolean("diagonals", g.Diagonals);
                if (g.Corners) w.WriteBoolean("corners", true);
                if (g.Sides) w.WriteBoolean("sides", true);
                if (g.Grows) w.WriteBoolean("grows", true);
            }
            w.WriteEndObject();
        }
        if (b.CountVisibility != "public") w.WriteString("counts", b.CountVisibility);
        WriteVars(w, b.Vars);
        w.WriteStartArray("spaces");
        foreach (var s in b.HandSpaces) WriteSpace(w, s);
        foreach (var id in b.OffSpaces) WriteOff(w, id);
        w.WriteEndArray();
        if (b.Look is { } look)
        {
            w.WriteStartObject("view");
            WriteLooks(w, "space", [("color", look.Color), ("image", look.Image), ("label", look.Label), ("name", look.Name)]);
            w.WriteEndObject();
        }
        w.WriteStartArray("links");
        foreach (var l in b.HandLinks) WriteLink(w, l);
        foreach (var id in b.OffLinks) WriteOff(w, id);
        w.WriteEndArray();
        w.WriteEndObject();
    }

    /// <summary>A generated space or link the definition switched off (26): only its id, after the entries that describe something.</summary>
    private static void WriteOff(Utf8JsonWriter w, string id)
    {
        w.WriteStartObject();
        w.WriteString("id", id);
        w.WriteBoolean("off", true);
        w.WriteEndObject();
    }

    internal static void WriteSpace(Utf8JsonWriter w, SpaceDef s)
    {
        w.WriteStartObject();
        w.WriteString("id", s.Id);
        w.WriteString("label", s.Label);
        w.WriteNumber("x", s.X);
        w.WriteNumber("y", s.Y);
        w.WriteNumber("w", s.W);
        w.WriteNumber("h", s.H);
        w.WriteString("outline", s.Outline);
        if (s.Color is not null) w.WriteString("color", s.Color);
        if (s.Image is not null) w.WriteString("image", s.Image);
        WriteProps(w, s.Props);
        WriteStarts(w, s.StateInitial);
        w.WriteEndObject();
    }

    /// <summary>A space's or link's own starting values, only when it has some.</summary>
    private static void WriteStarts(Utf8JsonWriter w, IReadOnlyDictionary<string, object?>? starts)
    {
        if (starts is not { Count: > 0 }) return;
        w.WriteStartObject("initial");
        foreach (var (key, value) in starts)
        {
            w.WritePropertyName(key);
            WriteValue(w, value);
        }
        w.WriteEndObject();
    }

    internal static void WriteLink(Utf8JsonWriter w, LinkDef l)
    {
        w.WriteStartObject();
        w.WriteString("id", l.Id);
        w.WriteString("from", l.From);
        w.WriteString("to", l.To);
        w.WriteString("kind", l.Kind);
        if (l.Label is not null) w.WriteString("label", l.Label);
        w.WriteBoolean("oneWay", l.OneWay);
        w.WriteBoolean("place", l.Place);
        if (l.Draw is { } draw) w.WriteBoolean("draw", draw);
        WriteProps(w, l.Props);
        WriteStarts(w, l.StateInitial);
        w.WriteEndObject();
    }

    /// <summary>A map is written as <c>{ "$map": [[key, value], ...] }</c>, entries in canonical order.</summary>
    public const string MapProperty = "$map";

    public static void WriteValue(Utf8JsonWriter w, object? v)
    {
        switch (v)
        {
            case null: w.WriteNullValue(); break;
            case bool b: w.WriteBooleanValue(b); break;
            case long n: w.WriteNumberValue(n); break;
            case string s: w.WriteStringValue(s); break;
            case List<object?> l:
                w.WriteStartArray();
                foreach (var x in l) WriteValue(w, x);
                w.WriteEndArray();
                break;
            case MapValue m:
                w.WriteStartObject();
                w.WriteStartArray(MapProperty);
                foreach (var (key, value) in m.Entries)
                {
                    w.WriteStartArray();
                    WriteValue(w, key);
                    WriteValue(w, value);
                    w.WriteEndArray();
                }
                w.WriteEndArray();
                w.WriteEndObject();
                break;
            default: throw new InvalidOperationException("Value cannot be written as JSON.");
        }
    }
}
