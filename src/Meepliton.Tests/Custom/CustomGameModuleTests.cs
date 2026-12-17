using System.Text.Json;
using FluentAssertions;
using Meepliton.Contracts;
using Meepliton.Engine;
using Meepliton.Games.Custom;
using Xunit;

namespace Meepliton.Tests.Custom;

public class CustomGameModuleTests
{
    private static readonly CustomGameModule Module = new();

    private static JsonDocument Options(string exampleId)
    {
        var json = ExampleDefinitions.All.Single(e => e.Id == exampleId).Json;
        return JsonDocument.Parse($"{{\"definitionId\":\"{exampleId}\",\"definition\":{json}}}");
    }

    private static List<PlayerInfo> Players(int n) =>
        Enumerable.Range(0, n).Select(i => new PlayerInfo($"user-{i}", $"Player {i}", null, i)).ToList();

    private static GameContext Ctx(JsonDocument state, string player, string actionJson) =>
        new(state, JsonDocument.Parse(actionJson), player, "room-1", 1);

    private static List<(string Player, string Action)> LegalActions(JsonDocument state, IEnumerable<string> players)
    {
        var all = new List<(string, string)>();
        foreach (var p in players)
        {
            var view = Module.ProjectStateForPlayer(state, p)!.RootElement;
            foreach (var a in view.GetProperty("legalActions").EnumerateArray())
                all.Add((p, $"{{\"type\":{JsonSerializer.Serialize(a.GetProperty("type").GetString())},\"params\":{a.GetProperty("params").GetRawText()}}}"));
        }
        return all;
    }

    [Fact]
    public void Metadata_MatchesContract()
    {
        Module.GameId.Should().Be("custom");
        Module.Name.Should().Be("Custom game");
        Module.MinPlayers.Should().Be(1);
        Module.MaxPlayers.Should().Be(8);
        Module.HasStateProjection.Should().BeTrue();
    }

    [Fact]
    public void RoundTrip_CreateApplyProject()
    {
        var state = Module.CreateInitialState(Players(2), Options("crazy-eights"));
        state.RootElement.GetProperty("engine").GetInt32().Should().Be(1);

        var projected = Module.ProjectStateForPlayer(state, "user-0")!.RootElement;
        projected.TryGetProperty("definition", out _).Should().BeFalse("the definition is never sent to clients");
        projected.TryGetProperty("rng", out _).Should().BeFalse();
        projected.GetProperty("name").GetString().Should().Be("Crazy Eights");
        var current = projected.GetProperty("currentPlayerId").GetString()!;

        var legal = LegalActions(state, [current]);
        legal.Should().NotBeEmpty();
        var result = Module.Handle(Ctx(state, current, legal[0].Action));
        result.RejectionReason.Should().BeNull();
        result.NewState.RootElement.GetProperty("turn").GetInt32().Should().BeGreaterThan(0);
        result.Effects.Should().BeEmpty();
    }

    [Fact]
    public void Handle_RejectsIllegalAndGarbageActions_WithoutThrowing()
    {
        var state = Module.CreateInitialState(Players(2), Options("crazy-eights"));
        var current = Module.ProjectStateForPlayer(state, "user-0")!.RootElement.GetProperty("currentPlayerId").GetString()!;
        var other = current == "user-0" ? "user-1" : "user-0";

        Module.Handle(Ctx(state, other, "{\"type\":\"draw\",\"params\":{}}")).RejectionReason.Should().NotBeNullOrEmpty();
        Module.Handle(Ctx(state, current, "{\"type\":\"nope\"}")).RejectionReason.Should().NotBeNullOrEmpty();
        Module.Handle(Ctx(state, current, "[1,2,3]")).RejectionReason.Should().NotBeNullOrEmpty();
        Module.Handle(Ctx(JsonDocument.Parse("{}"), current, "{\"type\":\"draw\"}")).RejectionReason.Should().NotBeNullOrEmpty();
    }

    [Fact]
    public void CrazyEights_PlayedToTheEnd_EmitsGameOverAndGameResultEffects()
    {
        var players = new[] { "user-0", "user-1", "user-2" };
        var state = Module.CreateInitialState(Players(3), Options("crazy-eights"));
        var rng = new Random(7);
        GameResult? last = null;

        for (var step = 0; step < 6000; step++)
        {
            var legal = LegalActions(state, players);
            legal.Should().NotBeEmpty("a game that is not over always has a legal action");
            var (player, action) = legal[rng.Next(legal.Count)];
            last = Module.Handle(Ctx(state, player, action));
            last.RejectionReason.Should().BeNull($"'{action}' came from the legal action list");
            state = last.NewState;
            if (last.Effects.Length > 0) break;
        }

        last.Should().NotBeNull();
        last!.Effects.Should().HaveCount(2);
        var over   = last.Effects.OfType<GameOverEffect>().Single();
        var result = last.Effects.OfType<GameResultEffect>().Single();
        result.WinnerIds.Should().HaveCount(1);
        over.WinnerId.Should().Be(result.WinnerIds[0]);
        players.Should().Contain(over.WinnerId!);

        var view = Module.ProjectStateForPlayer(state, "user-0")!.RootElement;
        view.GetProperty("result").GetProperty("winners")[0].GetString().Should().Be(over.WinnerId);
        view.GetProperty("legalActions").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public void SeveralWinners_EmitNullWinnerOnGameOverAndAllInResult()
    {
        // Euchre ends with a winning partnership; drive it with random legal play and check the effect shape.
        var players = new[] { "user-0", "user-1", "user-2", "user-3" };
        var state = Module.CreateInitialState(Players(4), Options("euchre"));
        var rng = new Random(3);
        GameResult? last = null;
        for (var step = 0; step < 20000; step++)
        {
            var legal = LegalActions(state, players);
            if (legal.Count == 0) break;
            var (player, action) = legal[rng.Next(legal.Count)];
            last = Module.Handle(Ctx(state, player, action));
            last.RejectionReason.Should().BeNull();
            state = last.NewState;
            if (last.Effects.Length > 0) break;
        }
        last!.Effects.OfType<GameResultEffect>().Single().WinnerIds.Should().HaveCount(2);
        last.Effects.OfType<GameOverEffect>().Single().WinnerId.Should().BeNull();
    }

    [Theory]
    [InlineData(1)]
    [InlineData(6)]
    public void CreateInitialState_WrongPlayerCount_ThrowsArgumentException(int count)
    {
        var act = () => Module.CreateInitialState(Players(count), Options("crazy-eights"));
        act.Should().Throw<ArgumentException>().WithMessage("*2-5 players*");
    }

    [Fact]
    public void CreateInitialState_MissingOrInvalidDefinition_ThrowsArgumentException()
    {
        var missing = () => Module.CreateInitialState(Players(2), null);
        missing.Should().Throw<ArgumentException>().WithMessage("*no game definition*");

        var noDef = () => Module.CreateInitialState(Players(2), JsonDocument.Parse("{}"));
        noDef.Should().Throw<ArgumentException>();

        var invalid = () => Module.CreateInitialState(Players(2), JsonDocument.Parse("""{"definition":{"schemaVersion":1}}"""));
        invalid.Should().Throw<ArgumentException>().WithMessage("*invalid*");
    }

    [Fact]
    public void CreateInitialState_BuildsTheTableForTheRealSeatCount_WhenAWhenReadsPlayerCount()
    {
        var merged = """
            { "schemaVersion": 1, "meta": { "name": "Seats", "minPlayers": 2, "maxPlayers": 4 },
              "zones": [ { "id": "town", "kind": "pile" } ],
              "components": [ { "id": "chip", "zone": "town", "count": 1 },
                              { "id": "spare", "zone": "town", "count": 1, "when": "playerCount > 2" } ],
              "actions": [ { "id": "pass", "label": "Pass", "effect": "log(\"x\");" } ], "phases": [ { "id": "turn", "actions": ["pass"] } ] }
            """;
        JsonDocument Room() => JsonDocument.Parse($"{{\"definitionId\":\"seats\",\"expansionIds\":[],\"options\":{{}},\"definition\":{merged}}}");
        int Pieces(int n) => Module.CreateInitialState(Players(n), Room()).RootElement.GetProperty("zones").GetProperty("town").GetArrayLength();

        Pieces(2).Should().Be(1);
        Pieces(4).Should().Be(2);
    }
}
