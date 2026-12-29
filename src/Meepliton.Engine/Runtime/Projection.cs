using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Builds what one player's client receives. The definition, the generator state and hidden
/// cards are never included; counts are always public.
/// </summary>
internal static class Projection
{
    /// <param name="tableOnly">True to stop after the table itself (stage, turn, players, values, places): what <see cref="AutoLog"/> compares.</param>
    /// <param name="said">A state whose glimpses are left out: the log has already said them (41.6).</param>
    public static byte[] Project(CompiledGame game, GameState state, string viewer, EngineLimits limits, bool tableOnly = false, GameState? said = null) =>
        Draw(game, game.Model, state, viewer, limits, tableOnly, only: null, said);

    /// <summary>
    /// The face of one piece as this viewer's table draws it, to keep as a glimpse (41.6): without what would let the piece
    /// be followed once it is out of sight, which is a value that names a piece and the pieces lying on it.
    /// </summary>
    public static byte[] Card(GameModel model, GameState state, string viewer, EngineLimits limits, string piece) =>
        Draw(null, model, state, viewer, limits, tableOnly: true, only: piece, already: null);

    private static byte[] Draw(CompiledGame? game, GameModel model, GameState state, string viewer, EngineLimits limits, bool tableOnly, string? only, GameState? already)
    {
        var budget = new Budget(limits);
        var hiddenIds = new HiddenIds(model, state, viewer);
        var appearance = new CardAppearance(model, state, budget, viewer, hiddenIds);
        var buffer = new ArrayBufferWriter<byte>(4096);
        using var w = new Utf8JsonWriter(buffer);

        if (only is not null)
        {
            WriteCard(w, only);
            w.Flush();
            return buffer.WrittenSpan.ToArray();
        }
        var phase = model.PhaseById[state.Phase]; // not asked for one card: setup runs before the first stage
        w.WriteStartObject();
        w.WriteNumber("engine", StateJson.EngineVersion);
        w.WriteString("name", model.Meta.Name);
        w.WriteString("phase", phase.Id);
        // A game with one stage has nothing to tell apart: no label.
        w.WriteString("phaseLabel", model.PhaseById.Count > 1 ? phase.Label : "");
        if (phase.Prompt is null || state.IsOver) w.WriteNull("prompt"); else w.WriteString("prompt", phase.Prompt);
        var current = state.IsOver ? null : state.Current;
        if (current is null) w.WriteNull("currentPlayerId"); else w.WriteString("currentPlayerId", current);

        w.WriteStartArray("activePlayerIds");
        var active = ActiveFor(model, state, budget);
        foreach (var id in active) w.WriteStringValue(id);
        w.WriteEndArray();

        // Simultaneous phases: everyone sees who has locked in a choice, only the chooser sees what it is.
        w.WriteString("mode", phase.Simultaneous ? "simultaneous" : "turns");
        w.WriteStartArray("submittedPlayerIds");
        foreach (var p in state.Players.Where(p => state.Submissions.ContainsKey(p.Id))) w.WriteStringValue(p.Id);
        w.WriteEndArray();

        var status = model.View.Status is { } text && Shown(text.Node, new Scope(null)) is { } said ? Values.Str(said) : null;
        if (status is null) w.WriteNull("status"); else w.WriteString("status", status);

        // What a choice still locked in will write over: shown as not yet known for whoever has chosen. Any of the stage's
        // actions, so that which one was chosen is not told.
        var choosing = state.Submissions.Count == 0 ? [] : phase.Actions.SelectMany(a => WritesMine(model.ActionById[a].Effect.Statements)).ToHashSet();
        // A value every one of them replaces with something of its own is last round's from the first choice on, for all who choose.
        var replaced = choosing.Where(v => phase.Actions.All(a => Replaces(model.ActionById[a], v))).ToHashSet();

        w.WriteStartArray("players");
        foreach (var p in state.Players)
        {
            w.WriteStartObject();
            w.WriteString("id", p.Id);
            w.WriteString("name", p.Name);
            w.WriteNumber("seat", p.Seat);
            if (state.Teams[p.Id] is { } team) w.WriteNumber("team", team); else w.WriteNull("team");
            w.WriteStartArray("vars");
            foreach (var v in model.Vars.Where(v => v.PerPlayer && v.Show && hiddenIds.SeesValue(new Owner(Owner.Player, p.Id), v)))
                WriteVar(w, model, state, appearance, hiddenIds, v, v.Compute is null ? state.PlayerVars[p.Id][v.Id] : Derived(v, new Owner(Owner.Player, p.Id), p.Id),
                    pending: (choosing.Contains(v.Id) && state.Submissions.ContainsKey(p.Id)) || (replaced.Contains(v.Id) && active.Contains(p.Id)));
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndArray();

        w.WriteStartArray("globals");
        foreach (var v in model.Vars.Where(v => !v.PerPlayer && v.Show && hiddenIds.SeesValue(Owner.TheGame, v)))
            WriteVar(w, model, state, appearance, hiddenIds, v, v.Compute is null ? state.Globals[v.Id] : Derived(v, Owner.TheGame, null));
        w.WriteEndArray();

        w.WriteStartArray("zones");
        foreach (var z in model.Zones)
            foreach (var owner in z.PerPlayer ? state.Players.Select(p => (string?)p.Id) : [null]) WriteZone(w, z, owner);
        w.WriteEndArray();

        w.WriteStartArray("boards");
        foreach (var b in state.Boards(model)) WriteBoard(w, b);
        w.WriteEndArray();

        // What the last move showed this viewer and they no longer see (41.6).
        var glimpsed = state.Glimpses.GetValueOrDefault(viewer)?.Where(g => !hiddenIds.Sees(g.Piece)).ToList() ?? [];
        var saidBefore = already?.Glimpses.GetValueOrDefault(viewer)?.Select(g => g.Piece).ToHashSet() ?? [];
        if (glimpsed.Any(g => !saidBefore.Contains(g.Piece)))
        {
            w.WriteStartObject("glimpsed");
            w.WriteNumber("seq", state.GlimpseSeq.GetValueOrDefault(viewer));
            w.WriteStartArray("pieces");
            foreach (var (g, n) in glimpsed.Select((g, n) => (g, n)))
            {
                if (saidBefore.Contains(g.Piece)) continue;
                w.WriteStartObject();
                w.WriteString("at", g.At);
                // Numbered by its place in this viewer's own list: nothing in it tells what anyone else was shown.
                var card = System.Text.Json.Nodes.JsonNode.Parse(g.Card)!.AsObject();
                card["id"] = $"glimpsed-{n}";
                w.WritePropertyName("card");
                card.WriteTo(w);
                w.WriteEndObject();
            }
            w.WriteEndArray();
            w.WriteEndObject();
        }
        if (tableOnly)
        {
            w.WriteEndObject();
            w.Flush();
            return buffer.WrittenSpan.ToArray();
        }

        WriteStyle(w);
        if (model.Table is { } table) WriteTable(w, table, model);

        var listing = new ListingNote();
        var legal = LegalActions.For(game!, state, viewer, limits, null, listing).Select(a => hiddenIds.Mask(a, appearance)).ToList();
        w.WriteStartArray("legalActions");
        foreach (var a in legal) WriteAction(w, a);
        w.WriteEndArray();
        if (listing.Cut is not null) w.WriteString("legalActionsCut", listing.Cut); // only when the list is not complete (24.1)

        // Refused choices and why (13.7): worked out as the viewer sees the table, less whatever is in fact legal.
        static string Choice(RunnableAction a) => a.Type + JsonSerializer.Serialize(a.Params.Values.Select(Values.Wire));
        var listed = legal.Select(Choice).ToHashSet();
        // One that names a piece the viewer cannot see is dropped: it would only show what the choice is made from.
        var refused = LegalActions.For(game!, state, viewer, limits, asSeen: hiddenIds)
            .Where(a => a.Params.Values.All(v => ReferenceEquals(hiddenIds.Mask(v), v)) && !listed.Contains(Choice(a))).ToList();
        if (refused.Count > 0)
        {
            w.WriteStartArray("refusedActions");
            foreach (var a in refused) WriteAction(w, a);
            w.WriteEndArray();
        }

        PromptView.Write(w, model, state, viewer, legal, appearance, hiddenIds, budget, WriteInputs);

        w.WritePropertyName("mySubmission");
        if (!state.Submissions.TryGetValue(viewer, out var mine)) w.WriteNullValue();
        else WriteAction(w, new RunnableAction(mine.Type, model.ActionById[mine.Type].Label,
            mine.Params.ToDictionary(kv => kv.Key, kv => hiddenIds.Mask(kv.Value)),
            mine.Params.ToDictionary(kv => kv.Key, kv => LabelOfSubmitted(kv.Value))));

        w.WriteStartArray("log");
        var lines = 0;
        foreach (var line in state.Log)
            if (line.For(viewer) is { } read) { w.WriteStringValue(read); lines++; }
        w.WriteEndArray();
        // Once old lines are dropped: every line this reader was ever given, so a reader of the kept ones can tell which are new.
        if (state.LogTotalFor(viewer) > lines) w.WriteNumber("logTotal", state.LogTotalFor(viewer));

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
        // The one allowance for drawing this table ran out: what was worked out after it is missing.
        if (budget.Exhausted) w.WriteBoolean("valuesCut", true);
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
            if (a.Backs is not null)
            {
                writer.WriteStartObject("backs");
                foreach (var (name, place) in a.Backs) writer.WriteString(name, place);
                writer.WriteEndObject();
            }
            if (a.Inputs is not null) WriteInputs(writer, a.Inputs);
            if (InputMap.Of(model, a) is { } map) WriteInputMap(writer, map);
            if (a.Side) writer.WriteBoolean("also", true); // a side move (31): it is not this player's turn
            if (a.Reason is not null) writer.WriteString("reason", a.Reason);
            writer.WriteEndObject();
        }

        // How the action may be taken other than by its button; written only when the definition says so (format reference, 21.3).
        void WriteInputMap(Utf8JsonWriter writer, LegalInputMap map)
        {
            writer.WriteStartObject("input");
            if (map.Button) writer.WriteBoolean("button", true);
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
                    writer.WriteString("from", route.From);
                    writer.WriteStartArray("steps");
                    foreach (var (link, from, to, label) in route.Steps)
                    {
                        writer.WriteStartObject();
                        writer.WriteString("link", link);
                        writer.WriteString("from", from);
                        writer.WriteString("to", to);
                        writer.WriteString("label", label);
                        writer.WriteEndObject();
                    }
                    writer.WriteEndArray();
                    writer.WriteStartArray("stops");
                    foreach (var stop in route.Stops) writer.WriteStringValue(stop);
                    writer.WriteEndArray();
                    if (route.Ends is not null)
                    {
                        writer.WriteStartArray("ends");
                        foreach (var end in route.Ends) writer.WriteStringValue(end);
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

        // A worked-out value as this viewer may be told it. A rule error gives nothing.
        object? Derived(VarDef v, Owner owner, object? self)
        {
            try
            {
                return appearance.Evaluator.WorkedOut(v, owner, self);
            }
            catch (RuleException)
            {
                return null;
            }
        }

        // What the status line says to this viewer: like a look, it reads as nothing what the viewer is not shown (33.2).
        object? Shown(Expr rule, Scope scope)
        {
            try
            {
                return appearance.Evaluator.Evaluate(rule, scope);
            }
            catch (RuleException)
            {
                return null;
            }
        }

        void WriteZone(Utf8JsonWriter writer, ZoneDef z, string? owner)
        {
            var key = PlaceContainer.KeyOf(z.Id, owner);
            var cards = state.Zones[key];
            writer.WriteStartObject();
            writer.WriteString("key", key);
            writer.WriteString("id", z.Id);
            writer.WriteString("label", z.Label);
            if (owner is null) writer.WriteNull("owner"); else writer.WriteString("owner", owner);
            writer.WriteString("layout", z.Layout);
            writer.WriteString("visibility", z.Visibility);
            if (z.Display != "pieces") writer.WriteString("display", z.Display);
            WriteCount(writer, z, owner, cards);
            WritePlaceValues(writer, key);
            // What the place's pieces look like face down (format reference, 19.2): their common back, when they all agree.
            if (model.View.CardBack is not null && cards.Count > 0 && appearance.Of(cards[0]).Back is { } back
                && cards.All(c => appearance.Of(c).Back == back)) back.Write(writer, "back");
            WriteCards(writer, z, owner, cards);
            writer.WriteEndObject();
        }

        // The pieces of one place of a container that this viewer may see, bottom to top; null when the container is closed to
        // them and nothing in the place was revealed to them. Which pieces a viewer sees is decided in one place (HiddenIds):
        // the container's visibility, then per-piece reveal and hide, and what lies on a piece follows its outermost place.
        void WriteCards(Utf8JsonWriter writer, PlaceContainer container, string? owner, List<string> cards)
        {
            var shown = cards.Where(hiddenIds.Sees).ToList();
            // What the game writes on the backs of the pieces this viewer does not see, when they all say the same.
            if (model.View.CardBackLabel is not null && shown.Count < cards.Count
                && cards.Where(c => !hiddenIds.Sees(c)).Select(c => appearance.Of(c).BackLabel).Distinct().ToList() is [{ } backLabel])
                writer.WriteString("backLabel", backLabel);
            if (shown.Count == 0 && !Sight.Shows(container.Visibility, owner, viewer))
            {
                writer.WriteNull("cards");
                return;
            }
            writer.WriteStartArray("cards");
            foreach (var id in shown) WriteCard(writer, id);
            writer.WriteEndArray();
        }

        void WriteCard(Utf8JsonWriter writer, string id)
        {
            var look = appearance.Of(id);
            var piece = state.Components[id];
            writer.WriteStartObject();
            writer.WriteString("id", id);
            writer.WriteString("label", look.Label);
            if (look.Detail is not null) writer.WriteString("detail", look.Detail);
            if (look.Mark is not null) writer.WriteString("mark", look.Mark);
            writer.WriteString("color", look.Color);
            ImageRef.Write(writer, "image", look.Image);
            if (look.Face != "plain") writer.WriteString("face", look.Face);
            if (look.Size != "m") writer.WriteString("size", look.Size);
            if (look.Back is not null) look.Back.Write(writer, "back");
            if (look.Shape is not null) writer.WriteString("shape", look.Shape);
            if (look.Shows is not null)
            {
                writer.WriteStartArray("shows");
                foreach (var shown in look.Shows)
                {
                    writer.WriteStartObject();
                    writer.WriteString("at", shown.At);
                    writer.WriteString("as", shown.As);
                    if (shown.Text is not null) writer.WriteString("text", shown.Text);
                    if (shown.Count > 0) writer.WriteNumber("count", shown.Count);
                    if (shown.Color is not null) writer.WriteString("color", shown.Color);
                    if (shown.Image is not null) shown.Image.Write(writer, "image");
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            }
            writer.WriteString("outline", look.Outline);
            writer.WriteNumber("aspect", look.Aspect);
            writer.WriteNumber("rotation", look.Rotation);
            writer.WriteStartObject("props");
            foreach (var (k, v) in piece.Props)
            {
                if (only is not null && NamesPiece(v)) continue;
                writer.WritePropertyName(k);
                Normalizer.WriteValue(writer, v);
            }
            WriteValues(writer, new Owner(Owner.Piece, id), model.SetById[piece.Set].Vars, id, faceOnly: only is not null);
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
            var carried = only is not null ? null : state.Zones.GetValueOrDefault(GameState.OnKey(id))?.Where(hiddenIds.Sees).ToList();
            if (carried is { Count: > 0 })
            {
                writer.WriteStartArray("on");
                foreach (var c in carried) WriteCard(writer, c);
                writer.WriteEndArray();
            }
            writer.WriteEndObject();
        }

        // The values of a place, written only when it declares some.
        void WritePlaceValues(Utf8JsonWriter writer, string key)
        {
            var vars = model.PlaceVars(key);
            if (vars.Count == 0) return;
            writer.WriteStartObject("state");
            WriteValues(writer, new Owner(Owner.Place, key), vars, Values.FromKey(model, state, key));
            writer.WriteEndObject();
            // The names to draw beside them, where the definition gives one.
            var named = vars.Where(v => v.Label != v.Id && hiddenIds.SeesValue(new Owner(Owner.Place, key), v)).ToList();
            if (named.Count == 0) return;
            writer.WriteStartObject("stateLabels");
            foreach (var v in named) writer.WriteString(v.Id, v.Label);
            writer.WriteEndObject();
        }

        // The one writer of a thing's values: each by name, left out when this viewer is not shown it (33.2). The id of a piece
        // the viewer cannot see is masked whether or not the value was declared to hold pieces (20.6).
        // True for a value that is a piece, or a list or map that holds one.
        bool NamesPiece(object? value) => value switch
        {
            string s => state.Components.ContainsKey(s),
            List<object?> list => list.Any(NamesPiece),
            MapValue map => map.Entries.Any(e => NamesPiece(e.Key) || NamesPiece(e.Value)),
            _ => false,
        };

        void WriteValues(Utf8JsonWriter writer, Owner owner, IReadOnlyList<VarDef> vars, object self, bool faceOnly = false)
        {
            foreach (var v in vars)
            {
                if (!hiddenIds.SeesValue(owner, v)) continue;
                var value = v.Compute is null ? state.Value(model, owner, v.Id) : Derived(v, owner, self);
                if (faceOnly && (v.Declaration.HoldsPieces || NamesPiece(value))) continue;
                writer.WritePropertyName(v.Id);
                Normalizer.WriteValue(writer, Values.Wire(hiddenIds.Mask(value)));
            }
        }

        // How many pieces a place holds: the built-in value "count", null for a viewer who is not shown it.
        void WriteCount(Utf8JsonWriter writer, PlaceContainer container, string? owner, List<string> cards)
        {
            if (hiddenIds.SeesCount(container, owner)) writer.WriteNumber("count", cards.Count);
            else writer.WriteNull("count");
        }

        void WriteBoard(Utf8JsonWriter writer, BoardDef b)
        {
            writer.WriteStartObject();
            if (b.Owner is not null) writer.WriteString("key", b.Key); // one player's copy (32.2): told apart by key, like a player's zone
            writer.WriteString("id", b.Id);
            if (b.Owner is not null) writer.WriteString("owner", b.Owner);
            writer.WriteString("label", b.Label);
            if (b.Generator is { Kind: "track", PerRow: 0 }) writer.WriteBoolean("loop", true);
            if (b.Visibility != "public") writer.WriteString("visibility", b.Visibility);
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
                if (appearance.NameOfSpace(b, sp, spaceLabel) is { } written) writer.WriteString("name", written);
                writer.WriteNumber("x", sp.X);
                writer.WriteNumber("y", sp.Y);
                writer.WriteNumber("w", sp.W);
                writer.WriteNumber("h", sp.H);
                writer.WriteString("outline", sp.Outline);
                if (spaceColor is null) writer.WriteNull("color"); else writer.WriteString("color", spaceColor);
                ImageRef.Write(writer, "image", spaceImage);
                WriteCount(writer, b, b.Owner, state.Zones[key]);
                WritePlaceValues(writer, key);
                WriteCards(writer, b, b.Owner, state.Zones[key]);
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
                    WriteCount(writer, b, b.Owner, state.Zones[b.KeyOf(l)]);
                    WriteCards(writer, b, b.Owner, state.Zones[b.KeyOf(l)]);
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
                if (bs.Shape != "filled") writer.WriteString("shape", bs.Shape);
                if (bs.LabelAt != "below") writer.WriteString("labelAt", bs.LabelAt);
                if (bs.Area is { } area) { writer.WriteStartArray("area"); foreach (var n in area) writer.WriteNumberValue(n); writer.WriteEndArray(); }
                if (!bs.Frame) writer.WriteBoolean("frame", false);
                if (!bs.Title) writer.WriteBoolean("title", false);
                writer.WriteEndObject();
            }
            writer.WriteEndObject();
            writer.WriteStartObject("zones");
            foreach (var (zone, zs) in style.ZoneList)
            {
                writer.WriteStartObject(zone);
                ImageRef.Write(writer, "image", Asset(zs.Image));
                if (zs.Fit != "contain") writer.WriteString("fit", zs.Fit);
                if (zs.Frame) writer.WriteBoolean("frame", true);
                if (!zs.Title) writer.WriteBoolean("title", false);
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

    private const string GonePiece = "a removed piece";

    /// <summary>The player values a script writes as <c>me.name</c>, wherever in it.</summary>
    private static IEnumerable<string> WritesMine(IReadOnlyList<Stmt> script) => script.SelectMany(s => s switch
    {
        AssignStmt { Target: GetExpr { Target: RefExpr { Name: "me" } } mine } => [mine.Prop],
        IfStmt i => WritesMine(i.Then).Concat(WritesMine(i.Else ?? [])),
        ForeachStmt f => WritesMine(f.Do),
        _ => [],
    });

    /// <summary>Whether the action always sets the actor's value to what was chosen or to a fixed one, whatever it was.</summary>
    private static bool Replaces(ActionDef action, string value) => action.Effect.Statements.Any(s =>
        s is AssignStmt { Target: GetExpr { Target: RefExpr { Name: "me" } } mine, Value: var to } && mine.Prop == value
        && (to is LiteralExpr || (to is RefExpr chosen && action.Params.Any(p => p.Name == chosen.Name))));

    private static void WriteVar(Utf8JsonWriter w, GameModel model, GameState state, CardAppearance appearance, HiddenIds hidden, VarDef v, object? value, bool pending = false)
    {
        // What the table says for a value: a choice's label, or the name of the player, piece or place it holds.
        string? LabelOfValue(VarDef of, object? held) => of.Decl switch
        {
            { Type: "choice" } choice => choice.LabelOf(held),
            { Type: "player" } => held is string p && state.PlayerById.TryGetValue(p, out var player) ? player.Name : "nobody",
            { Type: "piece" } => held is not string id ? "nothing" : !state.Components.ContainsKey(id) ? GonePiece : hidden.Sees(id) ? appearance.Of(id).Label : "?",
            { Type: "place" } => held is not string key ? "nothing" : state.PlaceOf(model, key)?.Space?.Label ?? model.Where(key).Container.Label,
            // A value with no type can hold a piece too, and keeps its id after the piece is destroyed.
            _ => held is string was && !state.Components.ContainsKey(was) && state.WasPiece(model, was) ? GonePiece : null,
        };

        w.WriteStartObject();
        w.WriteString("id", v.Id);
        w.WriteString("label", v.Label);
        w.WritePropertyName("value");
        // A piece's id is its identity, so a viewer who may not see the piece is not told which it is. This does not wait for the
        // value to be declared as holding pieces: one with no type can hold a piece just the same.
        Normalizer.WriteValue(w, hidden.Mask(value));
        if (LabelOfValue(v, value) is { } valueLabel) w.WriteString("valueLabel", valueLabel);
        if (v.Display != "value") w.WriteString("display", v.Display);
        if (pending) w.WriteBoolean("pending", true);
        // A track or a row of tokens is drawn up to the most the value can be, where the game says what that is.
        if (v.Display is "track" or "tokens" && v.Decl?.Max is { } most) w.WriteNumber("max", most);
        if (v.Display is "track" && v.Decl?.Min is { } least) w.WriteNumber("min", least);
        if (appearance.Image(v.Icon) is { } icon) icon.Write(w, "icon");
        w.WriteEndObject();
    }
}
