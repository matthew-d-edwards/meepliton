using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.1: the validator checks literals against what a property was declared to hold.</summary>
public class DeclaredLiteralTests
{
    private static JsonObject Def(string effect, string extraComponents = "")
    {
        var d = WithSections($$"""
            "zones": [ { "id": "box", "scope": "shared" } ],
            "components": [
              { "id": "units", "zone": "box", "count": 1, "vars": [ { "id": "mood", "type": "choice", "values": ["calm", "angry"] }, { "id": "wounded", "type": "toggle" } ] },
              { "id": "gems", "zone": "box", "count": 1, "vars": [ { "id": "mood", "type": "choice", "values": ["bright", "dull"] } ] }{{extraComponents}} ],
            "vars": [ { "id": "weather", "type": "choice", "values": ["sun", "rain", "storm"] },
                      { "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 10, "initial": 5 },
                      { "id": "tide", "type": "number", "min": 0, "max": 9, "clamp": true },
                      { "id": "free", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ { "id": "go", "effect": {{System.Text.Json.JsonSerializer.Serialize(effect)}} } ]
            """);
        return d;
    }

    private static Diagnostic? Find(string effect, string severity, string extraComponents = "") =>
        Validate(Def(effect, extraComponents)).Diagnostics.FirstOrDefault(d => d.Severity == severity);

    [Fact]
    public void Assigning_a_literal_that_can_never_fit_is_an_error()
    {
        var error = Find("weather = \"snow\";", "error");
        Assert.NotNull(error);
        Assert.Equal("actions[0].effect", error!.Path);
        Assert.Equal("\"snow\" can never be a value of 'weather': it takes sun, rain or storm.", error.Message);
        Assert.Equal("11 can never be a value of 'morale': it must be a whole number from 0 to 10.", Find("me.morale = 11;", "error")!.Message);
    }

    [Fact]
    public void A_literal_that_fits_is_fine_and_clamp_makes_a_number_fit()
    {
        Assert.Null(Find("weather = \"rain\"; me.morale = 10; tide = 50; free = \"anything\";", "error"));
    }

    [Fact]
    public void Comparing_with_a_literal_that_can_never_match_is_a_warning()
    {
        var warning = Find("if (weather == \"snow\") { free = 1; }", "warning");
        Assert.NotNull(warning);
        Assert.Equal("'weather' can never equal \"snow\": it takes sun, rain or storm.", warning!.Message);
        Assert.NotNull(Find("if (\"snow\" != weather) { free = 1; }", "warning"));
        Assert.Null(Find("if (weather == \"rain\") { free = 1; }", "warning"));
        Assert.True(Validate(Def("if (weather == \"snow\") { free = 1; }")).IsValid);
    }

    [Fact]
    public void Two_kinds_that_declare_one_name_accept_what_fits_either()
    {
        // 'mood' is calm/angry on units and bright/dull on gems: each literal fits one of them.
        Assert.Null(Find("var u = first(box); u.mood = \"calm\"; u.mood = \"dull\";", "error"));
        var error = Find("var u = first(box); u.mood = \"purple\";", "error");
        Assert.NotNull(error);
        Assert.Equal("\"purple\" can never be a value of 'mood': it takes calm, angry, bright or dull.", error!.Message);
        Assert.Null(Find("var u = first(box); if (u.mood == \"bright\") { free = 1; }", "warning"));
    }

    [Fact]
    public void A_name_that_is_also_a_fixed_property_somewhere_is_left_alone()
    {
        const string fixedMood = """, { "id": "rocks", "zone": "box", "count": 1, "props": { "mood": "grey" } }""";
        Assert.Null(Find("var u = first(box); u.mood = \"purple\";", "error", fixedMood));
    }
}
