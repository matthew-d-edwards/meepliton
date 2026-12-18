using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Builds what one player's client receives. The definition, the generator state and hidden
/// cards are never included; counts are always public.
/// </summary>
internal static class Projection
{
    public static byte[] Project(CompiledGame game, GameState state, string viewer, EngineLimits limits)
    {
        var model = game.Model;
        var budget = new Budget(limits);
        var appearance = new CardAppearance(model, state, budget, viewer);
        var hiddenIds = new HiddenIds(model, state, viewer);
        var phase = model.PhaseById[state.Phase];
        var buffer = new ArrayBufferWriter<byte>(4096);
        using var w = new Utf8JsonWriter(buffer);

        w.WriteStartObject();
        w.WriteNumber("engine", StateJson.EngineVersion);
        w.WriteString("name", model.Meta.Name);
        w.WriteString("phase", phase.Id);
        w.WriteString("phaseLabel", phase.Label);
        if (phase.Prompt is null || state.IsOver) w.WriteNull("prompt"); else w.WriteString("prompt", phase.Prompt);
        var current = state.IsOver ? null : state.Current;
        if (current is null) w.WriteNull("currentPlayerId"); else w.WriteString("currentPlayerId", current);

        w.WriteStartArray("activePlayerIds");
        foreach (var id in ActiveFor(model, state, budget)) w.WriteStringValue(id);
        w.WriteEndArray();

        // Simultaneous phases: everyone sees who has locked in a choice, only the chooser sees what it is.
        w.WriteString("mode", phase.Simultaneous ? "simultaneous" : "turns");
        w.WriteStartArray("submittedPlayerIds");
        foreach (var p in state.Players.Where(p => state.Submissions.ContainsKey(p.Id))) w.WriteStringValue(p.Id);
        w.WriteEndArray();

        var status = EvaluateStatus(model, state, budget, viewer);
        if (status is null) w.WriteNull("status"); else w.WriteString("status", status);

        w.WriteStartArray("players");
        foreach (var p in state.Players)
        {
            w.WriteStartObject();
            w.WriteString("id", p.Id);
            w.WriteString("name", p.Name);
            w.WriteNumber("seat", p.Seat);
            if (state.Teams[p.Id] is { } team) w.WriteNumber("team", team); else w.WriteNull("team");
            w.WriteStartArray("vars");
            foreach (var v in model.Vars.Where(v => v.PerPlayer && v.Show && Visible(v, p.Id)))
                WriteVar(w, appearance, hiddenIds, v, v.Compute is null ? state.PlayerVars[p.Id][v.Id] : Derived(v, p.Id));
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndArray();

        w.WriteStartArray("globals");
        foreach (var v in model.Vars.Where(v => !v.PerPlayer && v.Show && Visible(v, null)))
            WriteVar(w, appearance, hiddenIds, v, v.Compute is null ? state.Globals[v.Id] : Derived(v, null));
        w.WriteEndArray();

        w.WriteStartArray("zones");
        foreach (var z in model.Zones)
        {
            if (!z.PerPlayer) WriteZone(w, z, z.Id, null);
            else foreach (var p in state.Players) WriteZone(w, z, GameState.ZoneKey(z.Id, p.Id), p.Id);
        }
        w.WriteEndArray();

        w.WriteStartArray("boards");
        foreach (var b in model.Boards) WriteBoard(w, state.Board(b));
        w.WriteEndArray();

        WriteStyle(w);
        if (model.Table is { } table) WriteTable(w, table, model);

        var listing = new ListingNote();
        var legal = LegalActions.For(game, state, viewer, limits, null, listing).Select(a => hiddenIds.Mask(a, appearance)).ToList();
        w.WriteStartArray("legalActions");
        foreach (var a in legal) WriteAction(w, a);
        w.WriteEndArray();
        if (listing.Cut is not null) w.WriteString("legalActionsCut", listing.Cut); // only when the list is not complete (24.1)

        PromptView.Write(w, model, state, viewer, legal, appearance, hiddenIds, budget, WriteInputs);

        w.WritePropertyName("mySubmission");
        if (!state.Submissions.TryGetValue(viewer, out var mine)) w.WriteNullValue();
        else WriteAction(w, new RunnableAction(mine.Type, model.ActionById[mine.Type].Label,
            mine.Params.ToDictionary(kv => kv.Key, kv => hiddenIds.Mask(kv.Value)),
            mine.Params.ToDictionary(kv => kv.Key, kv => LabelOfSubmitted(kv.Value))));

        w.WriteStartArray("log");
        foreach (var line in state.Log) w.WriteStringValue(line);
        w.WriteEndArray();

        w.WritePropertyName("result");
        if (state.Winners is null) w.WriteNullValue();
        else
        {
            w.WriteStartObject();
            w.WriteStartArray("winners");
            foreach (var id in state.Winners) w.WriteStringValue(id);
            w.WriteEndArray();
            StateJson.WriteScores(w, state);
            w.WriteEndObject();
        }
        ClockView.Write(w, state);
        w.WriteEndObject();
        w.Flush();
        return buffer.WrittenSpan.ToArray();

        void WriteAction(Utf8JsonWriter writer, RunnableAction a)
        {
            writer.WriteStartObject();
            writer.WriteString("type", a.Type);
            writer.WriteString("label", a.Label);
            writer.WriteStartObject("params");
            foreach (var (name, value) in a.Params)
            {
                writer.WritePropertyName(name);
                Normalizer.WriteValue(writer, Values.Wire(value));
            }
            writer.WriteEndObject();
            writer.WriteStartObject("paramLabels");
            foreach (var (name, label) in a.ParamLabels) w.WriteString(name, label);
            writer.WriteEndObject();
            if (a.Inputs is not null) WriteInputs(writer, a.Inputs);
            if (InputMap.Of(model, a) is { } map) WriteInputMap(writer, map);
            if (a.Side) writer.WriteBoolean("also", true); // a side move (31): it is not this player's turn
            writer.WriteEndObject();
        }

        // How the action may be taken other than by its button; written only when the definition says so (format reference, 21.3).
        void WriteInputMap(Utf8JsonWriter writer, LegalInputMap map)
        {
            writer.WriteStartObject("input");
            if (map.Drag is { } drag)
            {
                writer.WriteStartObject("drag");
                writer.WriteString("piece", drag.Piece);
                if (drag.To is not null) writer.WriteString("to", drag.To);
                if (drag.Place is not null) writer.WriteString("place", drag.Place);
                writer.WriteEndObject();
            }
            if (map.Key is not null) writer.WriteString("key", map.Key);
            if (map.Gesture is { } gesture)
            {
                writer.WriteStartObject("gesture");
                writer.WriteString("kind", gesture.Kind);
                writer.WriteString("piece", gesture.Piece);
                writer.WriteEndObject();
            }
            writer.WriteEndObject();
        }

        void WriteInputs(Utf8JsonWriter writer, IReadOnlyList<RunnableInput> inputs)
        {
            writer.WriteStartArray("inputs");
            foreach (var input in inputs)
            {
                writer.WriteStartObject();
                writer.WriteString("name", input.Name);
                writer.WriteString("label", input.Label);
                writer.WriteString("kind", ActionParamDef.KindName(input.Kind));
                if (input.Candidates is not null)
                {
                    writer.WriteStartArray("candidates");
                    for (var i = 0; i < input.Candidates.Count; i++)
                    {
                        var (value, label) = input.Candidates[i];
                        writer.WriteStartObject();
                        writer.WritePropertyName("value");
                        Normalizer.WriteValue(writer, Values.Wire(value));
                        writer.WriteString("label", label);
                        if (input.Bounds is { } bounds)
                        {
                            // amounts (30.4): the least and the most of this kind
                            writer.WriteNumber("min", bounds[i].Min);
                            writer.WriteNumber("max", bounds[i].Max);
                        }
                        writer.WriteEndObject();
                    }
                    writer.WriteEndArray();
                }
                if (input.Min is { } min) writer.WriteNumber("min", min);
                if (input.Max is { } max) writer.WriteNumber("max", max);
                if (input.MaxLength is { } maxLength) writer.WriteNumber("maxLength", maxLength);
                if (input.Route is { } route)
                {
                    // route (29.5): everything a client needs to let the player choose the next link, with no further question to the server
                    writer.WriteString("from", route.From.Key);
                    writer.WriteStartArray("steps");
                    foreach (var (link, from, to, label) in route.Steps)
                    {
                        writer.WriteStartObject();
                        writer.WriteString("link", link.Key);
                        writer.WriteString("from", from.Key);
                        writer.WriteString("to", to.Key);
                        writer.WriteString("label", label);
                        writer.WriteEndObject();
                    }
                    writer.WriteEndArray();
                    writer.WriteStartArray("stops");
                    foreach (var stop in route.Stops) writer.WriteStringValue(stop.Key);
                    writer.WriteEndArray();
                    if (route.Ends is not null)
                    {
                        writer.WriteStartArray("ends");
                        foreach (var end in route.Ends) writer.WriteStringValue(end.Key);
                        writer.WriteEndArray();
                    }
                    if (route.Revisit) writer.WriteBoolean("revisit", true);
                }
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        // A submitted value is stored as it travelled (keys for places), so places are turned back into references to be labelled.
        string LabelOfSubmitted(object? value) => value switch
        {
            string id when state.Components.ContainsKey(id) => hiddenIds.Describe(id, appearance),
            List<object?> list => string.Join(", ", list.Select(LabelOfSubmitted)),
            string key when state.Zones.ContainsKey(key) || state.PlaceOf(model, key) is not null =>
                LegalActions.Describe(Values.FromKey(model, state, key), model, state, appearance),
            _ => LegalActions.Describe(value, model, state, appearance),
        };

        // Variable visibility: "owner" shows a player variable only to that player; "hidden" shows it to nobody.
        bool Visible(VarDef v, string? owner) => v.Visibility switch
        {
            "owner" => owner == viewer,
            "hidden" => false,
            _ => true,
        };

        object? Derived(VarDef v, string? player)
        {
            try
            {
                var scope = new Scope(null);
                if (player is not null) scope.Declare("player", player);
                return RuleEvaluators.Create(model, state, budget, viewer, allowRandom: false).Evaluate(v.Compute!.Node, scope);
            }
            catch (RuleException)
            {
                return null;
            }
        }

        void WriteZone(Utf8JsonWriter writer, ZoneDef z, string key, string? owner)
        {
            var cards = state.Zones[key];
            writer.WriteStartObject();
            writer.WriteString("key", key);
            writer.WriteString("id", z.Id);
            writer.WriteString("label", z.Label);
            if (owner is null) writer.WriteNull("owner"); else writer.WriteString("owner", owner);
            writer.WriteString("layout", z.Layout);
            writer.WriteString("visibility", z.Visibility);
            if (z.Display != "pieces") writer.WriteString("display", z.Display);
            writer.WriteNumber("count", cards.Count);
            WritePlaceValues(writer, key);
            // What the place's pieces look like face down (format reference, 19.2): their common back, when they all agree.
            if (model.View.CardBack is not null && cards.Count > 0 && appearance.Of(cards[0]).Back is { } back
                && cards.All(c => appearance.Of(c).Back == back)) back.Write(writer, "back");
            WriteCards(writer, "cards", z.Visibility, owner, cards);
            writer.WriteEndObject();
        }

        // The pieces of one place that this viewer may see, bottom to top; null when the place is closed to them.
        // Per-piece reveal adds pieces to what the place shows; hide removes them even from a public place.
        void WriteCards(Utf8JsonWriter writer, string name, string visibility, string? owner, List<string> cards)
        {
            var placeOpen = visibility is "public" or "top" || (visibility == "owner" && owner == viewer);
            var shown = new List<(string Id, bool Open)>();
            for (var i = 0; i < cards.Count; i++)
            {
                var info = state.Pieces.GetValueOrDefault(cards[i]);
                if (info?.Hidden == true) continue;
                var byPlace = visibility switch
                {
                    "public" => true,
                    "top" => i == cards.Count - 1,
                    "owner" => owner == viewer,
                    _ => false,
                };
                if (byPlace || info?.Reveal.Contains(viewer) == true) shown.Add((cards[i], byPlace));
            }
            if (!placeOpen && shown.Count == 0)
            {
                writer.WriteNull(name);
                return;
            }
            writer.WriteStartArray(name);
            foreach (var (id, open) in shown) WriteCard(writer, id, open);
            writer.WriteEndArray();
        }

        // `open` says the place showed this piece by its own rule (not only because it was revealed); what lies on a piece
        // follows its outermost place, so an open place shows the pieces on its pieces too (unless they are hidden).
        void WriteCard(Utf8JsonWriter writer, string id, bool open)
        {
            var look = appearance.Of(id);
            var piece = state.Components[id];
            writer.WriteStartObject();
            writer.WriteString("id", id);
            writer.WriteString("label", look.Label);
            if (look.Detail is not null) writer.WriteString("detail", look.Detail);
            writer.WriteString("color", look.Color);
            ImageRef.Write(writer, "image", look.Image);
            if (look.Face != "plain") writer.WriteString("face", look.Face);
            if (look.Size != "m") writer.WriteString("size", look.Size);
            if (look.Back is not null) look.Back.Write(writer, "back");
            writer.WriteString("outline", look.Outline);
            writer.WriteNumber("aspect", look.Aspect);
            writer.WriteNumber("rotation", look.Rotation);
            writer.WriteStartObject("props");
            foreach (var (k, v) in piece.Props)
            {
                writer.WritePropertyName(k);
                Normalizer.WriteValue(writer, v);
            }
            foreach (var k in piece.StateDefaults.Keys)
            {
                writer.WritePropertyName(k);
                var held = state.PieceValue(id, k);
                Normalizer.WriteValue(writer, hiddenIds.Mask(held)); // declared to hold pieces or not (20.6)
            }
            writer.WriteEndObject();
            if (look.Parts is not null)
            {
                writer.WriteStartArray("parts");
                foreach (var part in look.Parts)
                {
                    writer.WriteStartObject();
                    writer.WritePropertyName("value");
                    Normalizer.WriteValue(writer, part.Value);
                    writer.WriteString("label", part.Label);
                    ImageRef.Write(writer, "image", part.Image);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            }
            var carried = state.Zones.GetValueOrDefault(GameState.OnKey(id))?
                .Where(c => state.Pieces.GetValueOrDefault(c)?.Hidden != true && (open || state.Pieces.GetValueOrDefault(c)?.Reveal.Contains(viewer) == true))
                .ToList();
            if (carried is { Count: > 0 })
            {
                writer.WriteStartArray("on");
                foreach (var c in carried) WriteCard(writer, c, open);
                writer.WriteEndArray();
            }
            writer.WriteEndObject();
        }

        // The changeable values of a place (public to every viewer: keep secrets in hidden variables), written only when it declares some.
        void WritePlaceValues(Utf8JsonWriter writer, string key)
        {
            var decls = model.PlaceDecls(key);
            if (decls.Count == 0) return;
            writer.WriteStartObject("state");
            foreach (var d in decls)
            {
                var value = state.PlaceValue(model, key, d.Name);
                writer.WritePropertyName(d.Name);
                Normalizer.WriteValue(writer, hiddenIds.Mask(value));
            }
            writer.WriteEndObject();
        }

        void WriteBoard(Utf8JsonWriter writer, BoardDef b)
        {
            writer.WriteStartObject();
            writer.WriteString("id", b.Id);
            writer.WriteString("label", b.Label);
            if (b.Display != "pieces") writer.WriteString("display", b.Display);
            writer.WriteNumber("aspect", PictureAspect(model, b) ?? b.Aspect);
            writer.WriteStartArray("spaces");
            foreach (var sp in b.Spaces)
            {
                var key = b.KeyOf(sp);
                var (spaceLabel, spaceColor, spaceImage) = appearance.OfSpace(b, sp);
                writer.WriteStartObject();
                writer.WriteString("key", key);
                writer.WriteString("id", sp.Id);
                writer.WriteString("label", spaceLabel);
                writer.WriteNumber("x", sp.X);
                writer.WriteNumber("y", sp.Y);
                writer.WriteNumber("w", sp.W);
                writer.WriteNumber("h", sp.H);
                writer.WriteString("outline", sp.Outline);
                if (spaceColor is null) writer.WriteNull("color"); else writer.WriteString("color", spaceColor);
                ImageRef.Write(writer, "image", spaceImage);
                writer.WriteNumber("count", state.Zones[key].Count);
                WritePlaceValues(writer, key);
                WriteCards(writer, "cards", "public", null, state.Zones[key]);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
            writer.WriteStartArray("links");
            foreach (var l in b.Links)
            {
                var isPlace = b.IsPlace(l);
                var drawn = b.IsDrawn(l);
                if (!isPlace && !drawn) continue; // neither drawn nor a place: nothing for a client to show
                var (label, color) = appearance.OfLink(b, l);
                writer.WriteStartObject();
                if (isPlace) writer.WriteString("key", b.KeyOf(l)); else writer.WriteNull("key");
                writer.WriteString("id", l.Id);
                writer.WriteString("from", l.From);
                writer.WriteString("to", l.To);
                writer.WriteString("kind", l.Kind);
                if (label is null) writer.WriteNull("label"); else writer.WriteString("label", label);
                if (color is null) writer.WriteNull("color"); else writer.WriteString("color", color);
                writer.WriteBoolean("drawn", drawn);
                WritePlaceValues(writer, b.KeyOf(l)); // a link's changeable values (25), only on a board that declares some
                if (isPlace)
                {
                    writer.WriteNumber("count", state.Zones[b.KeyOf(l)].Count);
                    WriteCards(writer, "cards", "public", null, state.Zones[b.KeyOf(l)]);
                }
                else
                {
                    writer.WriteNumber("count", 0);
                    writer.WriteStartArray("cards");
                    writer.WriteEndArray();
                }
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        // Theme, art and per-board art. Asset names become asset ids (and sheet cells) here; the client never sees the manifest.
        void WriteStyle(Utf8JsonWriter writer)
        {
            ImageRef? Asset(string? name) => Images.Resolve(model.AssetByName, name);
            var style = model.Style;
            writer.WriteStartObject("style");
            writer.WriteStartObject("theme");
            foreach (var (key, value) in style.Theme) writer.WriteString(key, value);
            writer.WriteEndObject();
            ImageRef.Write(writer, "backgroundImage", Asset(style.BackgroundImage));
            ImageRef.Write(writer, "cardBackImage", Asset(style.CardBackImage));
            writer.WriteStartObject("icons");
            foreach (var (word, image) in style.IconList)
                if (Asset(image) is { } icon) icon.Write(writer, word);
            writer.WriteEndObject();
            writer.WriteStartObject("boards");
            foreach (var b in model.Boards)
            {
                var bs = style.Boards.FirstOrDefault(x => x.Board == b.Id).Style ?? new BoardStyle(null, true);
                writer.WriteStartObject(b.Id);
                ImageRef.Write(writer, "image", Asset(bs.Image));
                writer.WriteBoolean("showGrid", bs.ShowGrid);
                if (bs.Fit != "contain") writer.WriteString("fit", bs.Fit);
                if (bs.ShowSpaces != "always") writer.WriteString("showSpaces", bs.ShowSpaces);
                if (!bs.ShowLinks) writer.WriteBoolean("showLinks", false);
                if (!bs.ShowLabels) writer.WriteBoolean("showLabels", false);
                writer.WriteEndObject();
            }
            writer.WriteEndObject();
            writer.WriteStartObject("zones");
            foreach (var (zone, zs) in style.ZoneList)
            {
                writer.WriteStartObject(zone);
                ImageRef.Write(writer, "image", Asset(zs.Image));
                if (zs.Fit != "contain") writer.WriteString("fit", zs.Fit);
                writer.WriteEndObject();
            }
            writer.WriteEndObject();
            writer.WriteEndObject();
        }
    }
    /// <summary>
    /// A board with a whole-image picture takes that picture's shape (width over height, from the size the manifest states), so
    /// the spaces, which are percentages of the picture, line up. Null when there is no picture or its size is unknown.
    /// </summary>
    private static double? PictureAspect(GameModel model, BoardDef b)
    {
        var name = model.Style.Boards.FirstOrDefault(x => x.Board == b.Id).Style?.Image;
        return name is not null && !name.Contains('#') && model.AssetByName.TryGetValue(name, out var a) && a.Width > 0 && a.Height > 0
            ? (double)a.Width / a.Height : null;
    }

    private static List<string> ActiveFor(GameModel model, GameState state, Budget budget)
    {
        try
        {
            return EvaluationCycle.ActivePlayers(model, state, budget);
        }
        catch (RuleException)
        {
            return [];
        }
    }

    /// <summary>The table as the client reads it (<c>TableView</c>): groups are named <c>groups</c>, absent lists are null.</summary>
    private static void WriteTable(Utf8JsonWriter w, TableDef t, GameModel model)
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
        WriteNamesOrNull(w, "phone", t.Phone);
        WriteNamesOrNull(w, "playerPanel", t.PlayerPanel);
        w.WriteStartArray("groups");
        foreach (var g in t.Groups)
        {
            w.WriteStartObject();
            w.WriteString("id", g.Id);
            w.WriteString("label", g.Label);
            WriteNamesOrNull(w, "show", g.Show);
            w.WriteBoolean("tabs", g.Tabs);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        if (t.Widgets is not null) Normalizer.WriteWidgets(w, t.Widgets, name => Images.Resolve(model.AssetByName, name));
        w.WriteEndObject();
    }

    private static void WriteNamesOrNull(Utf8JsonWriter w, string name, IReadOnlyList<string>? names)
    {
        if (names is null) { w.WriteNull(name); return; }
        w.WriteStartArray(name);
        foreach (var n in names) w.WriteStringValue(n);
        w.WriteEndArray();
    }

    private static void WriteVar(Utf8JsonWriter w, CardAppearance appearance, HiddenIds hidden, VarDef v, object? value)
    {
        w.WriteStartObject();
        w.WriteString("id", v.Id);
        w.WriteString("label", v.Label);
        w.WritePropertyName("value");
        // A piece's id is its identity, so a viewer who may not see the piece is not told which it is. This does not wait for the
        // value to be declared as holding pieces: one written the old way, with no type, can hold a piece just the same.
        Normalizer.WriteValue(w, hidden.Mask(value));
        if (v.Decl is { Type: "choice" } choice && choice.LabelOf(value) is { } valueLabel) w.WriteString("valueLabel", valueLabel);
        if (v.Display != "value") w.WriteString("display", v.Display);
        if (appearance.Image(v.Icon) is { } icon) icon.Write(w, "icon");
        w.WriteEndObject();
    }

    private static string? EvaluateStatus(GameModel model, GameState state, Budget budget, string viewer)
    {
        if (model.View.Status is not { } status) return null;
        try
        {
            var v = RuleEvaluators.Create(model, state, budget, viewer, allowRandom: false).Evaluate(status.Node, new Scope(null));
            return v is null ? null : Values.Str(v);
        }
        catch (RuleException)
        {
            return null;
        }
    }
}
