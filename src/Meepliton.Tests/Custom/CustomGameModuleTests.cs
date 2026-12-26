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

    /// <summary>A game nobody has loaded yet, large enough that compiling it takes a while: a state as the database would hand it back.</summary>
    private static JsonDocument Unloaded(int n)
    {
        var d = System.Text.Json.Nodes.JsonNode.Parse(ExampleDefinitions.All.Single(e => e.Id == "brownout").Json)!;
        d["meta"]!["description"] = "Unloaded " + n + " " + Guid.NewGuid();
        using var options = JsonDocument.Parse($"{{\"definition\":{d.ToJsonString()}}}");
        var state = new CustomGameModule().CreateInitialState(Players(3), options);
        // Spelled as the database spells it, so the engine's cache has never seen this text.
        return Meepliton.Tests.Engine.LogAfterStorageTests.Stored(state);
    }

    [Fact]
    public void AGameNotInTheCache_IsCompiledOnce_AndThenFound()
    {
        var state = Unloaded(0);
        GameEngine.TryLoadFromState(state.RootElement, out _).Should().BeFalse();
        Module.ProjectStateForPlayer(state, "user-0").Should().NotBeNull();
        GameEngine.TryLoadFromState(state.RootElement, out var loaded).Should().BeTrue();
        GameEngine.LoadFromState(state.RootElement).Should().BeSameAs(loaded);
    }

    [Fact]
    public void StartingTheSameTableAgain_CompilesItsGameOnce()
    {
        using var definition = JsonDocument.Parse(ExampleDefinitions.All.Single(e => e.Id == "checkers").Json);
        GameEngine.CompileOnce(definition.RootElement).Should().BeSameAs(GameEngine.CompileOnce(definition.RootElement));
        var together = Enumerable.Range(0, 8).AsParallel().Select(_ => GameEngine.CompileOnce(definition.RootElement)).ToList();
        together.Should().OnlyContain(g => ReferenceEquals(g, together[0]));
    }

    [Fact]
    public void OnePersonCannotHaveManyGamesCompiledAtOnce_TheRestOfTheirRequestsAreTurnedAway_AndNobodyElseIs()
    {
        var module = new CustomGameModule();
        var states = Enumerable.Range(0, 8).Select(Unloaded).ToList();
        var other = Unloaded(99);
        var fresh = Unloaded(100);
        // user-0's first load is held open until everyone else has arrived, so the overlap does not depend on thread timing.
        using var release = new ManualResetEventSlim();
        using var turnedAway = new CountdownEvent(states.Count - 2);
        module.BeforeLoad = player => { if (player == "user-0") release.Wait(TimeSpan.FromSeconds(60)); };
        var outcomes = new System.Collections.Concurrent.ConcurrentBag<string>();
        var threads = states.Select(state => new Thread(() =>
        {
            try { outcomes.Add(module.ProjectStateForPlayer(state, "user-0") is null ? "the whole state" : "view"); }
            catch (GameBusyException e)
            {
                outcomes.Add(e.Message);
                turnedAway.Signal();
            }
        })).ToList();
        threads.ForEach(t => t.Start());
        try
        {
            turnedAway.Wait(TimeSpan.FromSeconds(30)).Should().BeTrue("one is being compiled, one waits, and the other six are turned away");
            module.ProjectStateForPlayer(other, "user-1").Should().NotBeNull("somebody else is not held up");
            // A turn that is turned away says so and changes nothing.
            var refused = module.Handle(Ctx(fresh, "user-0", """{ "type": "no-such-action" }"""));
            refused.RejectionReason.Should().Be("The game is being loaded. Try again in a moment.");
            refused.NewState.Should().BeSameAs(fresh);
            // The hub and the room endpoint are given nothing to send, never the whole state.
            new Meepliton.Api.Services.GameDispatcher(null!, [module], [], null!, null!)
                .ProjectStateForPlayerOrFull("custom", fresh, "user-0").Should().BeNull();
        }
        finally
        {
            release.Set();
        }
        threads.ForEach(t => t.Join());

        outcomes.Should().BeEquivalentTo(
            new[] { "view", "view" }.Concat(Enumerable.Repeat("The game is being loaded. Try again in a moment.", 6)),
            "a request turned away is given nothing, never everything");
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

        var invalid = () => Module.CreateInitialState(Players(2), JsonDocument.Parse("""{"definition":{"schemaVersion":5}}"""));
        invalid.Should().Throw<ArgumentException>().WithMessage("*invalid*");
    }

    [Fact]
    public void CreateInitialState_BuildsTheTableForTheRealSeatCount_WhenAWhenReadsPlayerCount()
    {
        var merged = """
            { "schemaVersion": 5, "meta": { "name": "Seats", "minPlayers": 2, "maxPlayers": 4 },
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

    // ---- clocks (format reference, 15.3) ----

    private sealed class ManualClock(DateTimeOffset start) : TimeProvider
    {
        private DateTimeOffset _now = start;
        public void Advance(TimeSpan by) => _now += by;
        public override DateTimeOffset GetUtcNow() => _now;
    }

    private static JsonDocument FuseOptions() => JsonDocument.Parse("""
        { "definitionId": "fuse", "definition": {
          "schemaVersion": 5,
          "meta": { "name": "Fuse", "minPlayers": 1, "maxPlayers": 2 },
          "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
          "vars": [ { "id": "bangs", "initial": 0, "show": true } ],
          "setup": "startTimer(\"fuse\", 30, \"Fuse\");",
          "phases": [ { "id": "play", "actions": ["wait"] } ],
          "actions": [ { "id": "wait", "effect": "log(\"x\");" } ],
          "rules": [ { "id": "bang", "on": "timer", "timer": "fuse", "do": "bangs += 1;" } ] } }
        """);

    [Fact]
    public void Tick_FiresATimerOnlyWhenTheServerClockSaysItIsDue_AndRejectsItBefore()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(2), FuseOptions());
        module.ProjectStateForPlayer(state, "user-0")!.RootElement.GetProperty("timers")[0].GetProperty("dueAt").GetString()
            .Should().Be("2030-01-01T00:00:30.000Z");

        clock.Advance(TimeSpan.FromSeconds(10));
        module.Handle(Ctx(state, "user-1", "{\"type\":\"$tick\"}")).RejectionReason.Should().Be("Nothing is due yet.");

        // a client cannot fast-forward: a time in the action is ignored
        clock.Advance(TimeSpan.FromSeconds(2));
        module.Handle(Ctx(state, "user-1", "{\"type\":\"$tick\",\"params\":{\"now\":\"2040-01-01T00:00:00Z\"}}")).RejectionReason
            .Should().NotBeNull();

        clock.Advance(TimeSpan.FromSeconds(30));
        var fired = module.Handle(Ctx(state, "user-1", "{\"type\":\"$tick\"}"));
        fired.RejectionReason.Should().BeNull();
        fired.NewState.RootElement.GetProperty("vars").GetProperty("g").GetProperty("bangs").GetInt32().Should().Be(1);
    }

    [Fact]
    public void Tick_IsLimitedToOneCheckPerSecondPerRoom_AndOnlyForSeatedPlayers()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(2), FuseOptions());
        clock.Advance(TimeSpan.FromSeconds(31));

        module.Handle(Ctx(state, "stranger", "{\"type\":\"$tick\"}")).RejectionReason.Should().Contain("not a player");
        // a check that was turned away does not use up the room's one a second: the seated player's check goes through
        var first = module.Handle(Ctx(state, "user-0", "{\"type\":\"$tick\"}"));
        first.RejectionReason.Should().BeNull();
        // one that fired something does: the next one in the room waits, whoever sends it
        module.Handle(Ctx(first.NewState, "user-1", "{\"type\":\"$tick\"}")).RejectionReason.Should().Contain("one a second");
        clock.Advance(TimeSpan.FromMilliseconds(CustomGameModule.MinTickIntervalMs));
        module.Handle(Ctx(first.NewState, "user-1", "{\"type\":\"$tick\"}")).RejectionReason.Should().Be("Nothing is due yet.");
        // other rooms are not slowed down by this one
        module.Handle(new GameContext(state, JsonDocument.Parse("{\"type\":\"$tick\"}"), "user-1", "room-2", 1)).RejectionReason.Should().BeNull();
    }

    [Fact]
    public void Tick_ThatWasRefusedJustBeforeTheDeadline_DoesNotMakeAnotherPlayersCheckTooSoon()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(2), FuseOptions());

        clock.Advance(TimeSpan.FromSeconds(29.9));
        module.Handle(Ctx(state, "user-0", "{\"type\":\"$tick\"}")).RejectionReason.Should().Be("Nothing is due yet.");
        clock.Advance(TimeSpan.FromSeconds(0.2)); // the fuse is due now
        module.Handle(Ctx(state, "user-1", "{\"type\":\"$tick\"}")).RejectionReason.Should().BeNull();
    }

    [Fact]
    public void Tick_FromOnePlayerOverAndOver_IsStillLimitedForThatPlayer()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(2), FuseOptions());

        clock.Advance(TimeSpan.FromSeconds(10));
        module.Handle(Ctx(state, "user-0", "{\"type\":\"$tick\"}")).RejectionReason.Should().Be("Nothing is due yet.");
        module.Handle(Ctx(state, "user-0", "{\"type\":\"$tick\"}")).RejectionReason.Should().Contain("one a second");
    }

    [Fact]
    public void AnOrdinaryActionAfterATimerRanOut_FiresItFirst()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(2), FuseOptions());
        clock.Advance(TimeSpan.FromSeconds(31));
        var result = module.Handle(Ctx(state, "user-0", "{\"type\":\"wait\"}"));
        result.RejectionReason.Should().BeNull();
        result.NewState.RootElement.GetProperty("vars").GetProperty("g").GetProperty("bangs").GetInt32().Should().Be(1);
    }

    [Fact]
    public void ANormalActionStillWorksInAGameWithClocks()
    {
        var clock = new ManualClock(new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var module = new CustomGameModule(clock);
        var state = module.CreateInitialState(Players(1), FuseOptions());
        var result = module.Handle(Ctx(state, "user-0", "{\"type\":\"wait\"}"));
        result.RejectionReason.Should().BeNull();
        result.NewState.RootElement.GetProperty("clock").GetProperty("timers").GetArrayLength().Should().Be(1);
    }
}
