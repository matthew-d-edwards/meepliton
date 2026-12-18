using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>A set's count as an expression over playerCount, worked out when a table is created.</summary>
public class CountExpressionTests
{
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [
          { "id": "things", "zone": "box", "count": "playerCount + 1" },
          { "id": "own", "zone": "hand", "scope": "player", "count": "max(1, 5 - playerCount)" },
          { "id": "mixed", "zone": "box", "count": 1, "items": [ { "id": "a", "count": "playerCount * 2" }, { "id": "b" } ] } ],
        "vars": [ { "id": "n", "initial": 0 } ],
        "setup": "n = count(box);"
        """;

    [Fact]
    public void Counts_follow_the_number_of_players_for_shared_per_player_and_item_counts()
    {
        var game = Compile(WithSections(Sections));
        foreach (var players in new[] { 2, 3 })
        {
            using var state = Start(game, players);
            var box = players + 1 + players * 2 + 1;             // things + item a + item b
            Assert.Equal(box, Zone(state, "box").Length);
            Assert.Equal(box, GlobalVar(state, "n").GetInt32());
            var perHand = Math.Max(1, 5 - players);
            Assert.All(Enumerable.Range(1, players), p => Assert.Equal(perHand, Zone(state, $"hand|p{p}").Length));
        }
    }

    [Fact]
    public void A_table_keeps_its_size_through_save_and_load()
    {
        var game = Compile(WithSections(Sections));
        var state = Start(game, 3);
        var action = Do(game, ref state, "p1", "noop");
        Assert.True(action.Accepted);
        Assert.Equal(3 + 1 + 6 + 1, Zone(state, "box").Length);
        var normalized = Validate(WithSections(Sections)).Normalized!.RootElement.GetRawText();
        Assert.True(Validate(normalized).IsValid);
    }

    [Fact]
    public void Counts_that_cannot_work_are_found_when_the_game_is_checked()
    {
        string Err(string count) => Diagnose(WithSections($$"""
            "vars": [ { "id": "score", "initial": 0 } ],
            "components": [ { "id": "things", "zone": "box", "count": "{{count}}" } ]
            """))!;
        Assert.Contains("cannot be used here", Err("size"));
        Assert.Contains("cannot be used here", Err("score"));
        Assert.Contains("whole number from 0 to", Err("playerCount - 10"));
        Assert.Contains("whole number from 0 to", Err("\\\"many\\\""));
        Assert.Contains("whole number from 0 to", Err("playerCount * 1000"));
        Assert.Contains("With 2 players the game has more than", Diagnose(WithSections("""
            "components": [ { "id": "a", "zone": "box", "count": "playerCount * 600" }, { "id": "b", "zone": "box", "count": 1000 } ]
            """))!);
    }
}
