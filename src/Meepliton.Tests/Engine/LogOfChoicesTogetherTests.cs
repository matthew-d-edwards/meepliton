using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestGames;
using static Meepliton.Tests.Engine.TestKit;
namespace Meepliton.Tests.Engine;

/// <summary>Choices made together: a line is never drawn from the table as it stood when the last choice was locked in.</summary>
public class LogOfChoicesTogetherTests
{
    static string[] Log(CompiledGame g, JsonDocument s, string v) => AutoLogTests.View(g, s, v).GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();
    static string Bare(CompiledGame g, JsonDocument s, string v)
    { var n = System.Text.Json.Nodes.JsonNode.Parse(AutoLogTests.View(g, s, v).GetRawText())!.AsObject(); n.Remove("log"); n.Remove("logTotal"); return n.ToJsonString(); }

    [Theory] [InlineData(true)] [InlineData(false)]
    public void Two_answers_of_the_last_chooser_that_leave_a_reader_s_views_the_same_read_the_same(bool withCard)
    {
        var game = Game("""
          "components": [ { "id": "c", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6] } } ],
          "view": { "card": { "label": "\"Card \" + str(card.n)" } },
          "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "table", "scope": "shared", "visibility": "public" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
          "vars": [ { "id": "flag", "scope": "shared", "initial": 0, "show": true } ],
          "setup": "foreach (p in players) { move(take(deck, 1), p.hand); }",
          "phases": [ { "id": "main", "mode": "simultaneous", "active": "all", "actions": ["ask"], "rules": [ { "on": "resolved", "do": "RESET" } ] } ],
          "actions": [ { "id": "ask", "label": "Ask", "effect": "hold(\"how\"); flag += 0;" } ],
          "prompts": [ { "id": "how", "text": "\"How?\"", "choices": [ { "id": "hard", "label": "Hard", "do": "HARD resume();" }, { "id": "soft", "label": "Soft", "do": "resume();" } ] } ]
          """.Replace("RESET", withCard ? "foreach (x in table) { move(x, at(players, 1).hand); }" : "flag = 0;").Replace("HARD", withCard ? "move(first(me.hand), table);" : "flag += 1;"), 2);
        var state = Start(game, 2);
        void Ans(ref JsonDocument s, string p, string c) => Assert.Null(Do(game, ref s, p, "$answer", new { prompt = PromptTests.OpenPromptId(game, s, p), choice = c }).Rejection);
        Assert.Null(Do(game, ref state, "p1", "ask").Rejection); Ans(ref state, "p1", "soft");
        Assert.Null(Do(game, ref state, "p2", "ask").Rejection);
        var other = state;
        Ans(ref state, "p2", "hard"); Ans(ref other, "p2", "soft");
        foreach (var v in new[] { "p1", "onlooker" })
        {
            Assert.Equal(Bare(game, state, v), Bare(game, other, v)); // the two answers leave this reader's table the same
            Assert.Equal(Log(game, other, v), Log(game, state, v));
        }
    }
}
