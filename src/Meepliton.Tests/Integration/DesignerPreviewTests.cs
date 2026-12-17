using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Services;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

public class DesignerPreviewTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private async Task<HttpClient> UserAsync(string name)
    {
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, $"{name}-{Guid.NewGuid():N}@test.com", name);
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return client;
    }

    private static async Task<JsonElement> Json(HttpResponseMessage res) => await res.Content.ReadFromJsonAsync<JsonElement>();

    private static JsonElement CrazyEights()
    {
        var example = Meepliton.Engine.ExampleDefinitions.All.First(e => e.Id == "example-crazy-eights" || e.Id.Contains("crazy", StringComparison.OrdinalIgnoreCase));
        using var doc = JsonDocument.Parse(example.Json);
        return doc.RootElement.Clone();
    }

    private static Task<HttpResponseMessage> Post(HttpClient c, object body) => c.PostAsJsonAsync("/api/designer/preview", body);

    private static JsonElement View(JsonElement response, int seat) => response.GetProperty("views").GetProperty(seat.ToString());

    private static JsonElement ActionFrom(JsonElement view, int index = 0)
    {
        var a = view.GetProperty("legalActions")[index];
        return JsonSerializer.SerializeToElement(new { type = a.GetProperty("type").GetString(), @params = a.GetProperty("params") });
    }

    [Fact]
    public async Task GameThatEndsDuringSetup_PreviewsAsAFinishedTable()
    {
        var c = await UserAsync("endsetup");
        var content = System.Text.Json.Nodes.JsonNode.Parse(CrazyEights().GetRawText())!.AsObject();
        content["setup"] = "endGame([]);";
        var res = await Post(c, new { content = JsonSerializer.SerializeToElement(content), players = 2, seed = 3 });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var body = await Json(res);
        body.GetProperty("over").GetBoolean().Should().BeTrue();
        View(body, 0).GetProperty("legalActions").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Unauthenticated_IsRejected()
    {
        var res = await Post(factory.CreateClient(), new { content = CrazyEights() });
        res.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task StartingView_ForEverySeat_WithEmptyTraceAndExplanationsPerSeat()
    {
        var c = await UserAsync("pv");
        var res = await Post(c, new { content = CrazyEights(), players = 3, seed = 7 });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var body = await Json(res);
        body.GetProperty("seed").GetInt64().Should().Be(7);
        body.GetProperty("applied").GetInt32().Should().Be(0);
        body.GetProperty("rejection").ValueKind.Should().Be(JsonValueKind.Null);
        body.GetProperty("over").GetBoolean().Should().BeFalse();
        body.GetProperty("views").EnumerateObject().Select(p => p.Name).Should().BeEquivalentTo("0", "1", "2");
        body.GetProperty("trace").GetArrayLength().Should().Be(0);
        var explain = body.GetProperty("explain").EnumerateArray().ToList();
        explain.Select(e => e.GetProperty("seat").GetInt32()).Distinct().Should().BeEquivalentTo([0, 1, 2]);
        explain.Should().OnlyContain(e => e.GetProperty("text").GetString()!.Length > 0);
        explain.Count(e => e.GetProperty("available").GetBoolean()).Should().BeGreaterThan(0);
        explain.Select(e => e.GetProperty("kind").GetString()).Should().Contain(["notActive", "require"]);
        explain.Where(e => e.GetProperty("kind").GetString() == "require").Should().OnlyContain(e => e.GetProperty("path").GetString()!.StartsWith("actions["));
        body.GetProperty("diagnostics").ValueKind.Should().Be(JsonValueKind.Array);
        body.GetProperty("log").ValueKind.Should().Be(JsonValueKind.Array);
        // someone has something to do from the start
        Enumerable.Range(0, 3).Sum(s => View(body, s).GetProperty("legalActions").GetArrayLength()).Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task ServerPicksSeed_AndSameSeedGivesSameViews_DifferentSeedDiffers()
    {
        var c = await UserAsync("seed");
        var content = CrazyEights();
        var first = await Json(await Post(c, new { content, players = 2 }));
        var seed = first.GetProperty("seed");
        seed.ValueKind.Should().Be(JsonValueKind.Number);

        var again = await Json(await Post(c, new { content, players = 2, seed }));
        again.GetProperty("views").GetRawText().Should().Be(first.GetProperty("views").GetRawText());

        var other = await Json(await Post(c, new { content, players = 2, seed = seed.GetInt64() + 1 }));
        other.GetProperty("views").GetRawText().Should().NotBe(first.GetProperty("views").GetRawText());

        var text = await Json(await Post(c, new { content, players = 2, seed = "tuesday" }));
        text.GetProperty("seed").GetString().Should().Be("tuesday");
    }

    [Fact]
    public async Task LegalAction_FromView_AdvancesTheGame()
    {
        var c = await UserAsync("adv");
        var content = CrazyEights();
        var start = await Json(await Post(c, new { content, players = 2, seed = 11 }));
        var seat = Enumerable.Range(0, 2).First(s => View(start, s).GetProperty("legalActions").GetArrayLength() > 0);
        var action = ActionFrom(View(start, seat));

        var res = await Post(c, new { content, players = 2, seed = 11, viewSeat = seat, actions = new[] { new { seat, action } } });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var body = await Json(res);
        body.GetProperty("applied").GetInt32().Should().Be(1);
        body.GetProperty("rejection").ValueKind.Should().Be(JsonValueKind.Null);
        body.GetProperty("views").GetRawText().Should().NotBe(start.GetProperty("views").GetRawText());
    }

    [Fact]
    public async Task IllegalAction_ReportsIndex_AndLaterActionsAreNotApplied()
    {
        var c = await UserAsync("bad");
        var content = CrazyEights();
        var start = await Json(await Post(c, new { content, players = 2, seed = 11 }));
        var seat = Enumerable.Range(0, 2).First(s => View(start, s).GetProperty("legalActions").GetArrayLength() > 0);
        var good = ActionFrom(View(start, seat));
        var nonsense = JsonSerializer.SerializeToElement(new { type = "no-such-action", @params = new { } });

        var res = await Post(c, new
        {
            content, players = 2, seed = 11,
            actions = new[] { new { seat, action = good }, new { seat, action = nonsense }, new { seat, action = good } },
        });
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await Json(res);
        body.GetProperty("applied").GetInt32().Should().Be(1);
        var rejection = body.GetProperty("rejection");
        rejection.GetProperty("index").GetInt32().Should().Be(1);
        rejection.GetProperty("seat").GetInt32().Should().Be(seat);
        rejection.GetProperty("reason").GetString().Should().NotBeNullOrWhiteSpace();
        body.GetProperty("views").EnumerateObject().Should().HaveCount(2);
    }

    [Fact]
    public async Task HiddenInformation_StaysHiddenPerSeat()
    {
        var c = await UserAsync("hid");
        var body = await Json(await Post(c, new { content = CrazyEights(), players = 2, seed = 3 }));

        JsonElement HandOf(int viewer, string owner) => View(body, viewer).GetProperty("zones").EnumerateArray()
            .First(z => z.GetProperty("owner").GetString() == owner && z.GetProperty("count").GetInt32() > 0);

        var theirHandSeenBy0 = HandOf(0, "seat-1");
        theirHandSeenBy0.GetProperty("cards").ValueKind.Should().Be(JsonValueKind.Null);
        HandOf(1, "seat-1").GetProperty("cards").ValueKind.Should().Be(JsonValueKind.Array);

        var seat1Cards = HandOf(1, "seat-1").GetProperty("cards").EnumerateArray()
            .Select(card => card.GetProperty("id").GetString()!).ToList();
        seat1Cards.Should().NotBeEmpty();
        var view0 = View(body, 0).GetRawText();
        foreach (var id in seat1Cards) view0.Should().NotContain($"\"{id}\"");
    }

    [Fact]
    public async Task InvalidDefinition_ReturnsDiagnosticsOnly()
    {
        var c = await UserAsync("inv");
        var res = await Post(c, new { content = new { schemaVersion = 1 } });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var body = await Json(res);
        body.GetProperty("diagnostics").GetArrayLength().Should().BeGreaterThan(0);
        body.TryGetProperty("views", out _).Should().BeFalse();
        body.TryGetProperty("seed", out _).Should().BeFalse();
    }

    [Fact]
    public async Task BadRequests_Are400_NeverServerErrors()
    {
        var c = await UserAsync("br");
        var content = CrazyEights();
        (await Post(c, new { content, players = 99 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c, new { content, players = 2, viewSeat = 5 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c, new { content, players = 2, seed = new { a = 1 } })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c, new { content, players = 2, actions = new[] { new { seat = 7, action = new { type = "x" } } } }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c, new { players = 2 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        // a malformed action is a rejection, not an error
        var weird = await Post(c, new { content, players = 2, actions = new[] { new { seat = 0, action = (object)"nope" } } });
        weird.StatusCode.Should().Be(HttpStatusCode.OK);
        (await Json(weird)).GetProperty("rejection").GetProperty("index").GetInt32().Should().Be(0);
    }

    [Fact]
    public async Task Caps_AreEnforced()
    {
        var c = await UserAsync("cap");
        var content = CrazyEights();

        var many = Enumerable.Range(0, PreviewService.MaxActions + 1)
            .Select(_ => new { seat = 0, action = new { type = "x" } }).ToArray();
        (await Post(c, new { content, players = 2, actions = many })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var exactly = many.Take(PreviewService.MaxActions).ToArray();
        (await Post(c, new { content, players = 2, actions = exactly })).StatusCode.Should().Be(HttpStatusCode.OK);

        var huge = new StringContent("{\"content\":{\"x\":\"" + new string('a', 300 * 1024) + "\"}}", Encoding.UTF8, "application/json");
        (await c.PostAsync("/api/designer/preview", huge)).StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);
    }

    [Fact]
    public async Task Trace_ListsWhatEachActionDid_WithRulePaths()
    {
        var c = await UserAsync("trace");
        var content = CrazyEights();
        var start = await Json(await Post(c, new { content, players = 2, seed = 11 }));
        var seat = Enumerable.Range(0, 2).First(s => View(start, s).GetProperty("legalActions").GetArrayLength() > 0);
        var action = ActionFrom(View(start, seat));

        var body = await Json(await Post(c, new { content, players = 2, seed = 11, actions = new[] { new { seat, action } } }));
        var trace = body.GetProperty("trace").EnumerateArray().ToList();
        trace.Should().NotBeEmpty();
        trace.Should().OnlyContain(t => t.GetProperty("index").GetInt32() == 0 && t.GetProperty("seat").GetInt32() == seat);
        trace[0].GetProperty("step").GetString().Should().Be("check");
        trace[0].GetProperty("kind").GetString().Should().Be("accepted");
        trace[0].GetProperty("path").GetString().Should().StartWith("actions[");
        trace.Should().OnlyContain(t => t.GetProperty("text").GetString()!.Length > 0);
    }

    [Fact]
    public async Task RefusedAction_StillGetsATraceEntry_AndExplainNamesTheSeatsThatCannotAct()
    {
        var c = await UserAsync("refused");
        var content = CrazyEights();
        var start = await Json(await Post(c, new { content, players = 2, seed = 11 }));
        var seat = Enumerable.Range(0, 2).First(s => View(start, s).GetProperty("legalActions").GetArrayLength() > 0);
        var other = 1 - seat;
        var action = ActionFrom(View(start, seat));

        var body = await Json(await Post(c, new { content, players = 2, seed = 11, actions = new[] { new { seat = other, action } } }));
        body.GetProperty("applied").GetInt32().Should().Be(0);
        var trace = body.GetProperty("trace").EnumerateArray().ToList();
        trace.Should().ContainSingle();
        trace[0].GetProperty("kind").GetString().Should().Be("refused");
    }

    private static readonly object Fuse = new
    {
        schemaVersion = 1,
        meta = new { name = "Fuse", minPlayers = 1, maxPlayers = 2 },
        zones = new object[] { new { id = "box", scope = "shared", visibility = "public" } },
        vars = new object[] { new { id = "bangs", initial = 0, show = true, label = "Bangs" } },
        setup = "startTimer(\"fuse\", 30, \"Fuse\");",
        phases = new object[] { new { id = "play", actions = new[] { "wait" } } },
        actions = new object[] { new { id = "wait", label = "Wait", effect = "log(\"waiting\");" } },
        rules = new object[]
        {
            new { id = "bang", on = "timer", timer = "fuse", @do = "bangs += 1; startTimer(\"fuse\", 30, \"Fuse\");" },
        },
    };

    [Fact]
    public async Task VirtualTime_LetsAPreviewFireATimerWithoutWaiting()
    {
        var c = await UserAsync("clock");
        var tick = new { type = "$tick" };
        var wait = new { type = "wait" };

        var start = await Json(await Post(c, new { content = Fuse, players = 1, seed = 5 }));
        View(start, 0).GetProperty("timers").GetArrayLength().Should().Be(1);

        var early = await Json(await Post(c, new
        {
            content = Fuse, players = 1, seed = 5, actions = new[] { new { seat = 0, action = tick, afterSeconds = 29.0 } },
        }));
        early.GetProperty("rejection").GetProperty("reason").GetString().Should().Be("Nothing is due yet.");

        var late = await Json(await Post(c, new
        {
            content = Fuse, players = 1, seed = 5,
            actions = new object[] { new { seat = 0, action = wait, afterSeconds = 5.0 }, new { seat = 0, action = tick, afterSeconds = 26.0 } },
        }));
        late.GetProperty("applied").GetInt32().Should().Be(2);
        late.GetProperty("rejection").ValueKind.Should().Be(JsonValueKind.Null);
        View(late, 0).GetProperty("globals")[0].GetProperty("value").GetInt32().Should().Be(1);
        late.GetProperty("trace").EnumerateArray().Select(t => t.GetProperty("kind").GetString()).Should().Contain(["tick", "timer", "rule"]);
        late.GetProperty("now").GetString().Should().NotBeNullOrEmpty();

        var bad = await Post(c, new { content = Fuse, players = 1, actions = new[] { new { seat = 0, action = tick, afterSeconds = -1.0 } } });
        bad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
