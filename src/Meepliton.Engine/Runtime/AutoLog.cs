using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// The line the engine writes for a move in a game that writes none itself (format reference, 41.4). The mover reads what they
/// did. Everyone else, in every game, reads <see cref="Seen"/>: a function of nothing but their own view before the move, their
/// own view after it, and who moved. Nothing about the game is looked up to decide that, so there is nothing to get wrong.
/// </summary>
internal static class AutoLog
{
    private const int MaxLength = 600, MaxWord = 24;
    private const char Whole = '\u0001'; // marks a list or a map, kept whole only to tell whether it changed
    private const string Hidden = "a hidden piece";

    /// <summary>What is written where a mover's name would be when nobody moved: a timer or a time limit ran out.</summary>
    public const string TimeRanOut = "Time ran out";

    /// <summary>What is written there when choices made together are carried out: what came of them is nobody's move.</summary>
    public const string EveryoneChose = "Everyone chose";

    /// <summary>The line for the change from <paramref name="before"/> to <paramref name="after"/>.</summary>
    /// <param name="mover">Who moved; null when nobody did (time ran out, or choices made together were carried out), and then every reader, whoever sent the action, reads only what they saw change.</param>
    /// <param name="together">True for what came of choices made together.</param>
    /// <param name="shownBefore">A state whose glimpses an earlier line of this move has already said, or that are not this move's.</param>
    /// <param name="action">The action taken; null for a move that only asked or answered a question, which the mover reads nothing about.</param>
    public static LogLine Line(CompiledGame game, GameState before, GameState after, EnginePlayer? mover, ActionRequest request, ActionDef? action, EngineLimits limits, bool together = false, GameState? shownBefore = null)
    {
        string For(string viewer)
        {
            try
            {
                using var was = JsonDocument.Parse(Projection.Project(game, before, viewer, limits, tableOnly: true));
                using var now = JsonDocument.Parse(Projection.Project(game, after, viewer, limits, tableOnly: true, shownBefore));
                return Seen(was.RootElement, now.RootElement, mover?.Name, together);
            }
            catch (RuleException)
            {
                return Seen(default, default, mover?.Name, together); // a table that cannot be drawn shows no change
            }
        }
        // The mover's line also names what the move showed them and then hid: their choices, which it could not name otherwise.
        string OwnAndShown(string viewer)
        {
            var said = Own(game.Model, before, after, mover!, request, action!);
            using var now = JsonDocument.Parse(Projection.Project(game, after, viewer, limits, tableOnly: true, shownBefore));
            var shown = Glimpsed(now.RootElement);
            return shown.Count == 0 ? said : $"{said.Replace($" ({Hidden})", "")}; {string.Join("; ", shown)}";
        }
        var onlooker = For("");
        var seats = new Dictionary<string, string?>();
        foreach (var p in after.Players)
            if (p.Id == mover?.Id) seats[p.Id] = action is null ? null : OwnAndShown(p.Id);
            else if (For(p.Id) is var line && line != onlooker) seats[p.Id] = line;
        return new LogLine(onlooker, seats);
    }

    /// <summary>
    /// The mover's own line: the action's label and what they chose. A piece is named as their own view shows it, after the move
    /// or, when the move took it out of their sight, before it; one they saw at neither time is not named.
    /// </summary>
    private static string Own(GameModel model, GameState before, GameState after, EnginePlayer who, ActionRequest request, ActionDef action)
    {
        var held = request.Type == EvaluationCycle.AnswerAction ? before.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string)?.Held : null;
        var parameters = held?.Params ?? request.Params;
        var (hidden, hid) = (new HiddenIds(model, after, who.Id), new HiddenIds(model, before, who.Id));
        var look = new CardAppearance(model, after, new Budget(EngineLimits.Default), who.Id);
        var looked = new CardAppearance(model, before, new Budget(EngineLimits.Default), who.Id);
        var line = new System.Text.StringBuilder($"{who.Name}: {action.Label}");
        int said = 0, withheld = 0;
        foreach (var c in action.Params.Where(p => p.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && parameters.ContainsKey(p.Name))
                     .SelectMany(p => parameters[p.Name] is List<object?> many ? many : [parameters[p.Name]]).OfType<string>())
        {
            var earlier = before.Components.ContainsKey(c) && (!after.Components.ContainsKey(c) || hidden.IsHiddenPiece(c));
            if (earlier ? hid.IsHiddenPiece(c) : hidden.IsHiddenPiece(c)) { withheld++; continue; }
            var words = earlier ? Undo.Words(model, before, hid, looked, c) : Undo.Words(model, after, hidden, look, c);
            if (words.StartsWith(who.Name + "'s ", StringComparison.Ordinal)) words = words[(who.Name.Length + 3)..];
            if (words.Length == 0 || said == 6) continue;
            line.Append(said == 0 ? " " : Undo.IsPlace(model, after, c) ? " \u2192 " : ", ").Append(words);
            said++;
        }
        if (said == 0 && withheld > 0) line.Append(" (a hidden piece)");
        return line.ToString();
    }

    /// <summary>
    /// What one reader saw change, from their two views and the mover's name alone: first the pieces that moved, appeared or
    /// went, then counts and values that changed, a new stage, a new turn. <c>&lt;name&gt; acted</c> when they saw nothing change.
    /// With no mover the line begins <see cref="TimeRanOut"/>, or <see cref="EveryoneChose"/> when
    /// <paramref name="together"/>, and is only that when nothing changed.
    /// </summary>
    public static string Seen(JsonElement before, JsonElement after, string? actor, bool together = false)
    {
        if (together) actor = null;
        var nobody = together ? EveryoneChose : TimeRanOut;
        var names = Names(before, after);
        var (was, now) = (new Table(before, names, actor), new Table(after, names, actor));

        // Pieces, grouped by where they went from and to.
        var moves = new List<(string From, string To, string Piece)>();
        var turned = new List<string>();
        var went = was.Pieces.Where(p => !now.Pieces.ContainsKey(p.Key)).Select(p => p.Value).ToList();
        foreach (var (id, at) in now.Pieces)
            if (!was.Pieces.TryGetValue(id, out var old)) moves.Add(("", at.Place, at.Label));
            else if (old.Key != at.Key) moves.Add((old.Place, at.Place, at.Label));
        foreach (var old in went)
            // Gone from sight while its place counts one more it does not show: turned face down where it lies.
            if (now.TurnOver(was, old.Key)) turned.Add($"{Short(old.Label)} turned face down");
            else moves.Add((old.Place, "", old.Label));
        var moved = Glimpsed(after).Concat(moves.GroupBy(m => (m.From, m.To)).Select(group =>
        {
            var what = group.Count() == 1 ? Short(group.First().Piece) : $"{group.Count()} pieces";
            return group.Key switch
            {
                ("", var to) => $"{what} \u2192 {to}",
                (var from, "") => $"{what} left {from}",
                var (from, to) => $"{what}, {from} \u2192 {to}",
            };
        }).Concat(turned)).ToList();

        // Counts and values, in the order the view lists them.
        var changed = new List<string>();
        foreach (var (key, (name, value)) in now.Values)
            if (was.Values.TryGetValue(key, out var old) && old.Value != value)
                changed.Add(value.StartsWith(Whole) || old.Value.StartsWith(Whole) ? $"{name} changed" : $"{name} {old.Value} \u2192 {value}");
        if (Text(before, "phase") != Text(after, "phase")) changed.Add($"stage {Short(Text(after, "phaseLabel") is { Length: > 0 } label ? label : Text(after, "phase"))}");
        if (Text(before, "currentPlayerId") != Text(after, "currentPlayerId") && names.TryGetValue(Text(after, "currentPlayerId"), out var next))
            changed.Add($"{next}'s turn");

        if (moved.Count + changed.Count == 0) return actor is null ? nobody : $"{actor} acted";
        var parts = moved.Concat(changed).ToList();
        // What does not fit is dropped a whole clause at a time, and counted.
        while (true)
        {
            var more = moved.Count + changed.Count - parts.Count;
            var line = $"{actor ?? nobody}: {string.Join("; ", parts)}{(more > 0 ? $"; +{more} more" : "")}";
            if (line.Length <= MaxLength) return line;
            if (parts.Count == 1) return line[..(MaxLength - 1)] + "\u2026";
            parts.RemoveAt(parts.Count - 1);
        }
    }

    /// <summary>The faces the reader's view says this move showed them and hid again.</summary>
    private static List<string> Glimpsed(JsonElement view) =>
        view.ValueKind == JsonValueKind.Object && view.TryGetProperty("glimpsed", out var glimpsed)
            ? [$"turned {string.Join(", ", Each(glimpsed, "pieces").Select(p => Short(Text(p.GetProperty("card"), "label"))))} face up, then face down"]
            : [];

    /// <summary>
    /// What the reader's two views call the things a value can hold: players, the pieces they see and places. A value is
    /// written by these names, never by an id.
    /// </summary>
    private static Dictionary<string, string> Names(JsonElement before, JsonElement after)
    {
        var names = new Dictionary<string, string>();
        foreach (var view in new[] { before, after }) // what they see now is the later word
        {
            foreach (var p in Each(view, "players")) names[Text(p, "id")] = Text(p, "name");
            foreach (var z in Each(view, "zones")) Place(Text(z, "key"), Text(z, "label"), z);
            foreach (var b in Each(view, "boards"))
            {
                var board = Text(b, "key") is { Length: > 0 } own ? own : Text(b, "id");
                var spaces = new Dictionary<string, string>();
                foreach (var s in Each(b, "spaces")) Place(Text(s, "key"), spaces[Text(s, "id")] = Text(s, "label"), s);
                foreach (var l in Each(b, "links"))
                    Place($"{board}@~{Text(l, "id")}", Text(l, "label") is { Length: > 0 } label ? label
                        : $"{spaces.GetValueOrDefault(Text(l, "from"), "?")} \u2013 {spaces.GetValueOrDefault(Text(l, "to"), "?")}", l);
            }
        }
        return names;

        void Place(string key, string label, JsonElement place)
        {
            names[key] = label;
            foreach (var card in Each(place, "cards")) Piece(card);
        }

        void Piece(JsonElement card)
        {
            names[Text(card, "id")] = Text(card, "label");
            foreach (var on in Each(card, "on")) Piece(on);
        }
    }

    /// <summary>One view's table, flattened: where each piece the reader sees is, and every count and value they are shown.</summary>
    private sealed class Table
    {
        /// <summary>Where each piece is: the place's name, and its key, which stays when a growing board renumbers its names.</summary>
        public readonly Dictionary<string, (string Key, string Place, string Label)> Pieces = [];
        public readonly Dictionary<string, (string Name, string Value)> Values = [];
        /// <summary>How many pieces each place counts but does not show.</summary>
        private readonly Dictionary<string, int> _unseen = [];
        private readonly Dictionary<string, string> _names;
        private readonly string? _actor;

        public Table(JsonElement view, Dictionary<string, string> names, string? actor)
        {
            (_names, _actor) = (names, actor);
            if (view.ValueKind != JsonValueKind.Object) return;
            foreach (var p in Each(view, "players"))
                foreach (var v in Each(p, "vars")) Value(Text(p, "id"), Owned(Text(p, "id"), Text(v, "label")), v);
            foreach (var v in Each(view, "globals")) Value("", Short(Text(v, "label")), v);
            foreach (var z in Each(view, "zones")) Place(z, Owned(Text(z, "owner"), Text(z, "label")));
            foreach (var b in Each(view, "boards"))
            {
                foreach (var s in Each(b, "spaces")) Place(s, Owned(Text(b, "owner"), Text(s, "label")));
                foreach (var l in Each(b, "links").Where(l => Text(l, "key").Length > 0))
                    Place(l, Owned(Text(b, "owner"), _names[Text(l, "key")]));
            }
        }

        /// <summary>Whether one of the pieces this table only counts at a place is shown by the other: taken once each.</summary>
        public bool TurnOver(Table other, string key)
        {
            var more = _unseen.GetValueOrDefault(key) - other._unseen.GetValueOrDefault(key);
            if (more <= 0) return false;
            _unseen[key]--;
            return true;
        }

        /// <summary>A player's thing is theirs by name, except the mover's own: the line already begins with their name.</summary>
        private string Owned(string owner, string label) => _names.TryGetValue(owner, out var name) && name != _actor ? $"{name}'s {Short(label)}" : Short(label);

        private void Value(string owner, string name, JsonElement v)
        {
            // "?" is how the view says a piece this reader does not see.
            var words = !v.TryGetProperty("valueLabel", out var label) ? Word(v.GetProperty("value")) : label.GetString() is "?" ? Hidden : Short(label.GetString() ?? "");
            Values[$"{owner} {Text(v, "id")}"] = (name, words);
        }

        private void Place(JsonElement place, string name)
        {
            var key = Text(place, "key");
            var cards = Each(place, "cards").ToList();
            // A count is told apart from the pieces only where it says more than they do.
            if (place.TryGetProperty("count", out var count) && count.ValueKind == JsonValueKind.Number && count.GetInt32() != cards.Count)
            {
                Values[$"{key} #"] = (name, count.GetRawText());
                _unseen[key] = count.GetInt32() - cards.Count;
            }
            if (place.TryGetProperty("state", out var state))
                foreach (var v in state.EnumerateObject())
                    Values[$"{key} {v.Name}"] = ($"{name} {Short(place.TryGetProperty("stateLabels", out var labels) && labels.TryGetProperty(v.Name, out var label) ? label.GetString()! : v.Name)}", Word(v.Value));
            foreach (var card in cards) Piece(card, key, name);
        }

        private void Piece(JsonElement card, string key, string place)
        {
            var (id, label) = (Text(card, "id"), Text(card, "label"));
            if (_actor is not null && label.StartsWith(_actor + "'s ", StringComparison.Ordinal)) label = label[(_actor.Length + 3)..];
            Pieces[id] = (key, place, label);
            if (card.TryGetProperty("props", out var props))
                foreach (var v in props.EnumerateObject()) Values[$"{id} {v.Name}"] = ($"{Short(label)} {Short(v.Name)}", Word(v.Value));
            foreach (var on in Each(card, "on")) Piece(on, $"{id} on", Short(label));
        }

        /// <summary>A value in a word or two, by name where it holds a thing; a list or a map is told apart only by whether it changed.</summary>
        private string Word(JsonElement value) => value.ValueKind switch
        {
            JsonValueKind.String when value.GetString()! is var text =>
                text.StartsWith(HiddenIds.TokenPrefix, StringComparison.Ordinal) ? Hidden : Short(_names.GetValueOrDefault(text, text)),
            JsonValueKind.Null => "nothing",
            JsonValueKind.True => "yes",
            JsonValueKind.False => "no",
            JsonValueKind.Number => value.GetRawText(),
            _ => Whole + value.GetRawText(),
        };
    }

    private static IEnumerable<JsonElement> Each(JsonElement of, string name) =>
        of.ValueKind == JsonValueKind.Object && of.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array ? list.EnumerateArray() : [];

    private static string Text(JsonElement of, string name) =>
        of.ValueKind == JsonValueKind.Object && of.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()! : "";

    private static string Short(string words)
    {
        words = string.Join(' ', words.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)); // a label may hold line breaks
        return words.Length == 0 ? "nothing" : words.Length <= MaxWord ? words : words[..(MaxWord - 1)] + "\u2026";
    }
}
