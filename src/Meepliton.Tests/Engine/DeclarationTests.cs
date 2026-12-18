using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.1: declared property values, loaded and normalized.</summary>
public class DeclarationTests
{
    private static JsonObject WithVar(string varJson)
    {
        var d = MinimalDefinition();
        d["vars"] = JsonNode.Parse("[" + varJson + "]");
        return d;
    }

    /// <summary>A piece type with the given values, written short as name: declaration (or name: starting value).</summary>
    private static JsonObject WithState(string stateJson)
    {
        var d = MinimalDefinition();
        d["components"] = JsonNode.Parse("""[ { "id": "things", "zone": "box", "count": 1 }, { "id": "units", "zone": "box", "count": 1, "items": [ { "id": "knight" } ] } ]""");
        var vars = new JsonArray();
        foreach (var (name, value) in JsonNode.Parse(stateJson)!.AsObject())
        {
            var declared = new JsonObject { ["id"] = name };
            if (value is JsonObject { } o && o.ContainsKey("type")) foreach (var (k, v) in o) declared[k] = v?.DeepClone();
            else declared["initial"] = value?.DeepClone();
            vars.Add(declared);
        }
        d["components"]![0]!["vars"] = vars;
        return d;
    }

    private static Diagnostic? Find(JsonNode def, string severity, string pathPart, string messagePart) =>
        Validate(def).Diagnostics.FirstOrDefault(d => d.Severity == severity && d.Path.Contains(pathPart) && d.Message.Contains(messagePart));

    private static void AssertError(JsonNode def, string path, string message) =>
        Assert.True(Find(def, "error", path, message) is not null,
            $"expected error at {path}: {message}; got " + string.Join("; ", Validate(def).Diagnostics.Select(d => $"{d.Severity} {d.Path}: {d.Message}")));

    private static void AssertWarning(JsonNode def, string path, string message) =>
        Assert.True(Find(def, "warning", path, message) is not null,
            $"expected warning at {path}: {message}; got " + string.Join("; ", Validate(def).Diagnostics.Select(d => $"{d.Severity} {d.Path}: {d.Message}")));

    private static string Normalized(JsonNode def) => Validate(def).Normalized!.RootElement.GetRawText();

    [Fact]
    public void A_wrong_type_is_an_error()
    {
        AssertError(WithVar("""{ "id": "w", "type": "colour" }"""), "vars[0].type",
            "'type' must be one of number, choice, toggle, text, player, piece, place, list or any.");
    }

    [Fact]
    public void A_choice_needs_values()
    {
        const string message = "A choice needs 'values': the values it may take (1 to 50 texts, whole numbers or true/false, no repeats).";
        AssertError(WithVar("""{ "id": "w", "type": "choice" }"""), "vars[0].values", message);
        AssertError(WithVar("""{ "id": "w", "type": "choice", "values": [] }"""), "vars[0].values", message);
        AssertError(WithVar("""{ "id": "w", "type": "choice", "values": ["a", "a"] }"""), "vars[0].values", message);
        AssertError(WithVar("""{ "id": "w", "type": "choice", "values": [1.5] }"""), "vars[0].values", message);
    }

    [Fact]
    public void A_label_for_something_that_is_not_a_value_is_a_warning()
    {
        var def = WithVar("""{ "id": "w", "type": "choice", "values": ["sun", "rain"], "labels": { "snow": "Snowy", "sun": "Sunny" } }""");
        AssertWarning(def, "vars[0].labels.snow", "'labels' names 'snow', which is not one of the values.");
        Assert.True(Validate(def).IsValid);
    }

    [Fact]
    public void Range_and_step_are_checked()
    {
        AssertError(WithVar("""{ "id": "m", "type": "number", "min": 5, "max": 1 }"""), "vars[0].min", "'min' must not be more than 'max'.");
        AssertError(WithVar("""{ "id": "m", "type": "number", "step": 0 }"""), "vars[0].step", "'step' must be a whole number above 0.");
        AssertError(WithVar("""{ "id": "m", "type": "number", "step": 1.5 }"""), "vars[0].step", "'step' must be a whole number.");
    }

    [Fact]
    public void Clamp_without_a_range_is_a_warning()
    {
        AssertWarning(WithVar("""{ "id": "m", "type": "number", "clamp": true }"""), "vars[0].clamp", "'clamp' needs 'min' or 'max' to pin to.");
    }

    [Fact]
    public void A_limit_that_belongs_to_another_type_is_a_warning_naming_that_key()
    {
        var def = WithVar("""{ "id": "m", "type": "number", "values": ["a"], "maxLength": 5 }""");
        AssertWarning(def, "vars[0].values", "'values' belongs to choice properties; it is ignored here.");
        AssertWarning(def, "vars[0].maxLength", "'maxLength' belongs to text properties; it is ignored here.");
    }

    [Fact]
    public void A_piece_kind_must_exist()
    {
        AssertError(WithState("""{ "target": { "type": "piece", "kind": "ghost" } }"""), "components[0].vars[0].kind",
            "'kind' must name a piece type or type/item: there is no 'ghost'.");
        Assert.True(Validate(WithState("""{ "a": { "type": "piece", "kind": "units" }, "b": { "type": "piece", "kind": "units/knight" } }""")).IsValid);
        AssertError(WithState("""{ "a": { "type": "piece", "kind": "units/dragon" } }"""), "kind", "there is no 'units/dragon'");
    }

    [Fact]
    public void A_list_needs_a_type_that_is_not_a_list()
    {
        const string message = "A list needs 'of': the type of its values (not another list).";
        AssertError(WithVar("""{ "id": "h", "type": "list" }"""), "vars[0].of", message);
        AssertError(WithVar("""{ "id": "h", "type": "list", "of": "list" }"""), "vars[0].of", message);
        AssertError(WithVar("""{ "id": "h", "type": "list", "of": { "type": "list", "of": "number" } }"""), "vars[0].of", message);
        Assert.True(Validate(WithVar("""{ "id": "h", "type": "list", "of": "number", "max": 7 }""")).IsValid);
    }

    [Fact]
    public void Text_length_is_limited()
    {
        AssertError(WithVar("""{ "id": "n", "type": "text", "maxLength": 0 }"""), "vars[0].maxLength", "'maxLength' must be 1 to 1000.");
        AssertError(WithVar("""{ "id": "n", "type": "text", "maxLength": 1001 }"""), "vars[0].maxLength", "'maxLength' must be 1 to 1000.");
    }

    [Fact]
    public void A_starting_value_that_does_not_fit_is_an_error()
    {
        AssertError(WithVar("""{ "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 10, "initial": "five" }"""), "vars[0].initial",
            "The starting value \"five\" is not allowed");
        AssertError(WithVar("""{ "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 10, "initial": 11 }"""), "vars[0].initial",
            "The starting value 11 is not allowed for 'morale': it must be a whole number from 0 to 10.");
        AssertError(WithVar("""{ "id": "w", "type": "choice", "values": ["a", "b"], "initial": "c" }"""), "vars[0].initial",
            "The starting value \"c\" is not allowed for 'w': it must be one of a, b.");
        AssertError(WithState("""{ "wounded": { "type": "toggle", "initial": "yes" } }"""), "components[0].vars[0].initial",
            "it must be true or false.");
    }

    [Fact]
    public void Starting_values_default_by_type()
    {
        var def = WithState("""
            { "n": { "type": "number" }, "m": { "type": "number", "min": 3 }, "c": { "type": "choice", "values": ["x", "y"] },
              "t": { "type": "toggle" }, "s": { "type": "text" }, "l": { "type": "list", "of": "number" },
              "p": { "type": "player" }, "e": { "type": "piece" }, "q": { "type": "place" }, "a": { "type": "any" } }
            """);
        var state = JsonNode.Parse(Normalized(def))!["components"]![0]!["vars"]!.AsArray().ToDictionary(v => (string)v!["id"]!, v => v);
        Assert.Equal(0, (int)state["n"]!["initial"]!);
        Assert.Equal(3, (int)state["m"]!["initial"]!);
        Assert.Equal("x", (string)state["c"]!["initial"]!);
        Assert.False((bool)state["t"]!["initial"]!);
        Assert.Equal("", (string)state["s"]!["initial"]!);
        Assert.Empty(state["l"]!["initial"]!.AsArray());
        Assert.Null(state["p"]!["initial"]);
        Assert.Null(state["e"]!["initial"]);
        Assert.Null(state["q"]!["initial"]);
        Assert.Null(state["a"]!["initial"]);
        Assert.Equal(200, (int)state["s"]!["maxLength"]!);
    }

    [Fact]
    public void A_number_default_is_pinned_into_its_range()
    {
        var def = WithVar("""{ "id": "d", "type": "number", "max": -2 }""");
        Assert.Equal(-2, (int)JsonNode.Parse(Normalized(def))!["vars"]![0]!["initial"]!);
    }

    [Fact]
    public void Declarations_are_written_in_a_fixed_order()
    {
        var def = WithVar("""{ "id": "w", "type": "choice", "labels": { "sun": "Sunny" }, "initial": "rain", "values": ["sun", "rain"] }""");
        var v = JsonNode.Parse(Normalized(def))!["vars"]![0]!.AsObject();
        Assert.Equal(["id", "scope", "initial", "type", "values", "labels", "label", "show", "visibility"], v.Select(p => p.Key).ToArray());
        var state = JsonNode.Parse(Normalized(WithState("""{ "m": { "initial": 4, "clamp": true, "max": 9, "type": "number", "min": 1, "step": 3 } }""")))!["components"]![0]!["vars"]![0]!.AsObject();
        Assert.Equal(["id", "initial", "type", "min", "max", "step", "clamp"], state.Select(p => p.Key).ToArray());
    }

    [Fact]
    public void Normalizing_twice_gives_the_same_output()
    {
        var def = WithState("""
            { "n": { "type": "number", "min": 1, "max": 9, "step": 2, "clamp": true, "initial": 3 },
              "c": { "type": "choice", "values": ["x", 2, true], "labels": { "x": "Ex", "2": "Two" } },
              "l": { "type": "list", "of": { "type": "piece", "kind": "units" }, "max": 4 }, "plain": 5 }
            """);
        def["vars"] = JsonNode.Parse("""[ { "id": "w", "type": "text", "maxLength": 20, "initial": "hi" } ]""");
        var first = Validate(def);
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var once = first.Normalized!.RootElement.GetRawText();
        var second = Validate(JsonNode.Parse(once)!);
        Assert.True(second.IsValid, string.Join("; ", second.Diagnostics.Select(d => d.Message)));
        Assert.Equal(once, second.Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void An_old_style_definition_normalizes_without_declarations()
    {
        var def = WithState("""{ "hp": 3, "tag": "x" }""");
        var state = JsonNode.Parse(Normalized(def))!["components"]![0]!["vars"]!;
        Assert.Equal("""[{"id":"hp","initial":3},{"id":"tag","initial":"x"}]""", state.ToJsonString());
    }

    [Fact]
    public void The_model_keeps_declarations_for_vars_and_pieces()
    {
        var def = WithState("""{ "hp": 3, "wounded": { "type": "toggle" } }""");
        def["vars"] = JsonNode.Parse("""[ { "id": "w", "type": "choice", "values": ["a"] }, { "id": "old", "initial": 1 } ]""");
        var result = Validate(def);
        Assert.True(result.IsValid);
        Assert.Contains("\"type\":\"toggle\"", result.Normalized!.RootElement.GetRawText());
    }
}
