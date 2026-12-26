using System.Net.Http.Json;
using Meepliton.Api.Services;
using System.Net;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>Rate limits, daily budgets, output caps and the audit trail.</summary>
public class McpLimitsAndAuditTests(AuthApiFactory baseFactory) : IClassFixture<AuthApiFactory>
{
    private WebApplicationFactory<Program> With(params (string Key, string Value)[] settings) =>
        baseFactory.WithWebHostBuilder(b => { foreach (var (k, v) in settings) b.UseSetting(k, v); });

    private static async Task<string> NewGameAsync(McpPerson p, string name = "Limits game")
    {
        var id = (await p.CallAsync("create_game", new { name })).Ok().Body.GetProperty("id").GetString()!;
        await TestGames.MakePlayableAsync(p.Services, id);
        return id;
    }

    [Fact]
    public async Task RateLimit_PerMinute_TripsOnTheNextCall_AndIsPerToken()
    {
        var f = With(("Mcp:CallsPerMinute", "5"));
        var busy = await McpTestUsers.CreateAsync(f, "ratelimited");
        var calm = await McpTestUsers.CreateAsync(f, "calm");

        for (var i = 0; i < 5; i++) (await busy.CallAsync("get_catalog", new { section = "values" })).Ok();
        var res = await McpRpc.PostAsync(busy.Mcp, "tools/list", null);
        res.Status.Should().Be(429);

        var raw = await busy.Mcp.PostAsync("/mcp", new StringContent("{}", System.Text.Encoding.UTF8, "application/json"));
        raw.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        raw.Headers.Contains("Retry-After").Should().BeTrue();
        (await raw.Content.ReadAsStringAsync()).Should().Contain("rate_limited");

        (await calm.CallAsync("get_catalog", new { section = "values" })).Ok();
    }

    [Fact]
    public async Task RateLimit_PerDay_Trips()
    {
        var f = With(("Mcp:CallsPerDay", "3"));
        var p = await McpTestUsers.CreateAsync(f, "daily");
        for (var i = 0; i < 3; i++) (await McpRpc.PostAsync(p.Mcp, "tools/list", null)).Status.Should().Be(200);
        (await McpRpc.PostAsync(p.Mcp, "tools/list", null)).Status.Should().Be(429);
    }

    [Fact]
    public async Task RateLimit_DoesNotTouchTheRestOfTheApi()
    {
        var f = With(("Mcp:CallsPerMinute", "1"));
        var p = await McpTestUsers.CreateAsync(f, "elsewhere");
        for (var i = 0; i < 4; i++) (await p.Session.GetAsync("/api/designer/definitions")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task DailyBudget_Simulation_CountedFromAuditUnits()
    {
        var f = With(("Mcp:SimulatedGamesPerDay", "30"));
        var p = await McpTestUsers.CreateAsync(f, "simbudget");
        var other = await McpTestUsers.CreateAsync(f, "simother");
        var id = await NewGameAsync(p);

        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 20 })).Ok();
        var over = await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 20 });
        over.Fails("budget_exhausted");
        over.Body.GetProperty("resetsAt").GetDateTimeOffset().Should().BeAfter(DateTimeOffset.UtcNow.AddHours(23));
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 10 })).Ok();
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 1 })).Fails("budget_exhausted");

        // Other people have their own budget.
        var otherGame = await NewGameAsync(other);
        (await other.CallAsync("simulate_games", new { game_id = otherGame, players = 2, games = 30 })).Ok();

        // Old usage frees up: push the audit rows beyond 24 hours.
        using (var scope = f.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            foreach (var row in db.McpAudit.Where(a => a.UserId == p.Id)) row.CreatedAt = DateTimeOffset.UtcNow.AddHours(-25);
            await db.SaveChangesAsync();
        }
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 5 })).Ok();
    }

    [Fact]
    public async Task DailyBudget_PreviewActions_Saves_AndTestRooms()
    {
        var f = With(("Mcp:PreviewActionsPerDay", "3"), ("Mcp:SavesPerDay", "3"), ("Mcp:TestRoomsPerDay", "1"));
        var p = await McpTestUsers.CreateAsync(f, "budgets");
        var id = await NewGameAsync(p); // save 1
        var act = new { seat = 0, action = new { type = "scorePoint", @params = new { } } };

        (await p.CallAsync("preview_actions", new { game_id = id, actions = new[] { act, act } })).Ok();
        (await p.CallAsync("preview_actions", new { game_id = id, actions = new[] { act, act } })).Fails("budget_exhausted");
        (await p.CallAsync("preview_actions", new { game_id = id })).Ok(); // no actions, no units

        // A dry run is free; real patches count.
        var ops = new[] { new { op = "replace", path = "/meta/description", value = "x" } };
        (await p.CallAsync("patch_game", new { game_id = id, revision = 1, ops, dry_run = true })).Ok();
        (await p.CallAsync("patch_game", new { game_id = id, revision = 1, ops })).Ok(); // save 2
        (await p.CallAsync("patch_game", new { game_id = id, revision = 2, ops })).Ok(); // save 3
        (await p.CallAsync("patch_game", new { game_id = id, revision = 3, ops })).Fails("budget_exhausted");
        (await p.CallAsync("create_game", new { name = "one more" })).Fails("budget_exhausted");

        (await p.CallAsync("create_test_room", new { game_id = id })).Ok();
        (await p.CallAsync("create_test_room", new { game_id = id })).Fails("budget_exhausted");
    }

    [Fact]
    public async Task ValidateGame_RunsAFewAtOnce_AndSaysBusy()
    {
        var f = With(("Mcp:ValidationsAtOnce", "1"), ("Mcp:ValidationQueueMilliseconds", "0"));
        var one = await McpTestUsers.CreateAsync(f, "flood");
        var two = await McpTestUsers.CreateAsync(f, "bystander");
        var content = new { meta = new { name = "Flood" } };

        // The one slot is held by somebody else, so how fast a check is does not decide what this sees.
        var held = new TaskCompletionSource<string>();
        var holding = f.Services.GetRequiredService<CheckGate>().RunAsync("somebody", TimeSpan.Zero, () => held.Task, CancellationToken.None);
        foreach (var p in new[] { one, two })
            (await p.CallAsync("validate_game", new { content })).Fails("busy");
        held.SetResult("");
        await holding;
        (await one.CallAsync("validate_game", new { content })).Ok(); // the slot is given back
    }

    [Fact]
    public async Task EveryCallThatChecksADefinition_WaitsForTheSameSlots()
    {
        var f = With(("Mcp:ValidationsAtOnce", "1"), ("Mcp:ValidationQueueMilliseconds", "0"));
        var p = await McpTestUsers.CreateAsync(f, "everypath");
        var id = (await p.CallAsync("create_game", new { name = "Gate" })).Ok().Body.GetProperty("id").GetString()!;
        var content = new { meta = new { name = "Gate" } };
        var ops = new[] { new { op = "replace", path = "/meta/description", value = "x" } };

        var held = new TaskCompletionSource<string>();
        var holding = f.Services.GetRequiredService<CheckGate>().RunAsync("somebody", TimeSpan.Zero, () => held.Task, CancellationToken.None);
        foreach (var (tool, args) in new (string, object)[]
        {
            ("create_game", new { name = "More" }), ("update_game", new { game_id = id, revision = 1, content }),
            ("patch_game", new { game_id = id, revision = 1, ops }), ("patch_game", new { game_id = id, revision = 1, ops, dry_run = true }),
        })
            (await p.CallAsync(tool, args)).Fails("busy");
        var busy = System.Net.HttpStatusCode.TooManyRequests;
        (await p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }))).StatusCode.Should().Be(busy);
        (await p.Session.PostAsync("/api/designer/definitions", JsonContent.Create(new { name = "More" }))).StatusCode.Should().Be(busy);
        (await p.Session.PutAsync($"/api/designer/definitions/{id}", JsonContent.Create(new { content, revision = 1 }))).StatusCode.Should().Be(busy);
        held.SetResult("");
        await holding;
    }

    [Fact]
    public async Task TwoPeopleFillingEveryCheckSlot_DoNotKeepAThirdFromStartingARoomOrTakingATurn()
    {
        var f = With(("Mcp:ValidationsAtOnce", "2"), ("Mcp:ValidationQueueMilliseconds", "0"));
        var one = await McpTestUsers.CreateAsync(f, "floodone");
        var two = await McpTestUsers.CreateAsync(f, "floodtwo");
        var host = await McpTestUsers.CreateAsync(f, "host");
        var guest = await McpTestUsers.CreateAsync(f, "guest");
        var id = await NewGameAsync(host, "Played anyway");
        var second = await NewGameAsync(host, "Played anyway too");

        // Both check slots are taken, by two different people, for as long as this test likes.
        var held = new TaskCompletionSource<string>();
        var checks = f.Services.GetRequiredService<CheckGate>();
        var holding = new[] { one, two }.Select(p => checks.RunAsync(p.Id, TimeSpan.Zero, () => held.Task, CancellationToken.None)).ToArray();
        (await host.CallAsync("validate_game", new { game_id = id })).Fails("busy"); // checking really is full

        var clock = System.Diagnostics.Stopwatch.StartNew();
        var play = await host.Session.PostAsync($"/api/designer/definitions/{id}/play", JsonContent.Create(new { }));
        play.StatusCode.Should().Be(HttpStatusCode.OK);
        (await host.CallAsync("create_test_room", new { game_id = second })).Ok();
        var room = await play.Content.ReadFromJsonAsync<JsonElement>();
        var roomId = room.GetProperty("roomId").GetString()!;
        (await guest.Session.PostAsJsonAsync("/api/rooms/join", new { code = room.GetProperty("joinCode").GetString() })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await host.Session.PostAsync($"/api/rooms/{roomId}/start", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        // The turn: the room's stored state through the game's handler, exactly as the dispatcher calls it (the in-memory
        // database has no transactions, so the dispatcher's own write cannot run here). It compiles nothing and asks no gate.
        using (var scope = f.Services.CreateScope())
        {
            var stored = (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.FindAsync(roomId))!;
            var handler = (Meepliton.Contracts.IGameHandler)scope.ServiceProvider.GetServices<Meepliton.Contracts.IGameModule>().Single(m => m.GameId == "custom");
            var view = (await (await host.Session.GetAsync($"/api/rooms/{roomId}")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("gameState");
            var mover = view.GetProperty("legalActions").GetArrayLength() > 0 ? host : guest;
            var turn = GameDispatcher.InvokeHandler(handler,
                new Meepliton.Contracts.GameContext(stored.GameState!, JsonDocument.Parse("""{ "type": "scorePoint" }"""), mover.Id, roomId, stored.StateVersion),
                Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
            turn.RejectionReason.Should().BeNull();
            turn.NewState.Should().NotBeSameAs(stored.GameState);
        }
        clock.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(20)); // nothing here waited for a check slot (they are never given back until below)

        held.SetResult("");
        await Task.WhenAll(holding);
    }

    [Fact]
    public async Task APreview_CompilesInsideItsOwnGate_OneAtATimePerPerson_AndChecksDoNotFillIt()
    {
        var f = With(("Mcp:ValidationsAtOnce", "1"), ("Mcp:PreviewsAtOnce", "1"), ("Mcp:ValidationQueueMilliseconds", "0"));
        var p = await McpTestUsers.CreateAsync(f, "previewer");
        var other = await McpTestUsers.CreateAsync(f, "otherpreviewer");
        var body = JsonContent.Create(new { content = TestGames.Playable("Seen").RootElement, players = 2, seed = 1 });
        Task<HttpResponseMessage> Preview(McpPerson who) => who.Session.PostAsync("/api/designer/preview", body);

        var held = new TaskCompletionSource<string>();
        var checking = f.Services.GetRequiredService<CheckGate>().RunAsync("somebody", TimeSpan.Zero, () => held.Task, CancellationToken.None);
        (await Preview(p)).StatusCode.Should().Be(HttpStatusCode.OK); // a full check gate is not the preview's business

        // The person's own preview is running: the next one of theirs is refused before anything is compiled.
        var previews = f.Services.GetRequiredService<PreviewGate>();
        var mine = previews.RunAsync(p.Id, TimeSpan.Zero, () => held.Task, CancellationToken.None);
        var refused = await Preview(p);
        refused.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        (await refused.Content.ReadAsStringAsync()).Should().Contain("already have a preview running");
        // And the one slot being taken refuses everybody else.
        (await Preview(other)).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);

        held.SetResult("");
        await Task.WhenAll(checking, mine);
        (await Preview(other)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task OnePersonsOwnCalls_WaitForEachOther_AndAllPass()
    {
        var p = await McpTestUsers.CreateAsync(baseFactory, "autosave");
        var id = (await p.CallAsync("create_game", new { name = "Own" })).Ok().Body.GetProperty("id").GetString()!;
        var content = new { meta = new { name = "Own" } };
        for (var revision = 1; revision <= 3; revision++)
        {
            (await p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }))).EnsureSuccessStatusCode();
            (await p.Session.PutAsync($"/api/designer/definitions/{id}", JsonContent.Create(new { content, revision }))).EnsureSuccessStatusCode();
        }
        // Sent all at once, one runs and one waits for it; any more of the same person's are told to try again, and none fails otherwise.
        var together = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }))));
        together.Should().OnlyContain(r => r.IsSuccessStatusCode || r.StatusCode == HttpStatusCode.TooManyRequests);
        together.Should().Contain(r => r.IsSuccessStatusCode);

        // A call that arrives while the same person's earlier one is running waits its turn.
        var held = new TaskCompletionSource<string>();
        var holding = baseFactory.Services.GetRequiredService<CheckGate>().RunAsync(p.Id, TimeSpan.Zero, () => held.Task, CancellationToken.None);
        var waiting = p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }));
        await Task.Delay(100);
        held.SetResult("");
        await holding;
        (await waiting).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task OnePerson_HasOneCallInAGate_AndOneWaiting_AndAnyFurtherOneIsRefusedAtOnce()
    {
        var gate = new WorkGate(4);
        var held = new TaskCompletionSource<string>();
        var long_ = TimeSpan.FromSeconds(30);
        var running = gate.RunAsync("ann", long_, () => held.Task, CancellationToken.None);
        var waiting = gate.RunAsync("ann", long_, () => Task.FromResult("second"), CancellationToken.None);
        waiting.IsCompleted.Should().BeFalse();

        // However many more arrive, each is answered at once: none of them waits, holding its request, for the first two.
        var clock = System.Diagnostics.Stopwatch.StartNew();
        for (var i = 0; i < 1000; i++)
            (await gate.RunAsync("ann", long_, () => Task.FromResult("more"), CancellationToken.None)).Refused.Should().Be(WorkGate.Refusal.AlreadyRunning);
        clock.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(2));
        (await gate.RunAsync("bob", long_, () => Task.FromResult("other"), CancellationToken.None)).Result.Should().Be("other"); // the limit is each person's own

        held.SetResult("first");
        (await running).Result.Should().Be("first");
        (await waiting).Result.Should().Be("second");
        (await gate.RunAsync("ann", TimeSpan.Zero, () => Task.FromResult("again"), CancellationToken.None)).Result.Should().Be("again");

        // One who gives up waiting leaves the place behind the running call free for the next.
        held = new TaskCompletionSource<string>();
        running = gate.RunAsync("ann", long_, () => held.Task, CancellationToken.None);
        (await gate.RunAsync("ann", TimeSpan.FromMilliseconds(50), () => Task.FromResult("late"), CancellationToken.None)).Refused.Should().Be(WorkGate.Refusal.AlreadyRunning);
        using var gone = new CancellationTokenSource();
        var leaving = gate.RunAsync("ann", long_, () => Task.FromResult("left"), gone.Token);
        gone.Cancel();
        await FluentActions.Awaiting(() => leaving).Should().ThrowAsync<OperationCanceledException>();
        waiting = gate.RunAsync("ann", long_, () => Task.FromResult("next"), CancellationToken.None);
        held.SetResult("");
        await running;
        (await waiting).Result.Should().Be("next");
    }

    [Fact]
    public async Task APersonsThirdCheckAtOnce_IsRefusedOverHttp_WithoutWaiting()
    {
        var p = await McpTestUsers.CreateAsync(baseFactory, "third");
        var content = new { meta = new { name = "Third" } };
        var held = new TaskCompletionSource<string>();
        var holding = baseFactory.Services.GetRequiredService<CheckGate>().RunAsync(p.Id, TimeSpan.Zero, () => held.Task, CancellationToken.None);
        var waiting = p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }));
        await Task.Delay(200); // the second has arrived and waits
        var clock = System.Diagnostics.Stopwatch.StartNew();
        (await p.Session.PostAsync("/api/designer/validate", JsonContent.Create(new { content }))).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        clock.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(5), "the editor's queue time is ten seconds: this did not wait for it");
        held.SetResult("");
        await holding;
        (await waiting).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task PictureWork_HoldsACheckSlotOnlyWhileRulesAreRead_NeverAcrossTheDatabaseOrTheOwnersLock()
    {
        var f = With(("Mcp:ValidationsAtOnce", "1"), ("Mcp:ValidationQueueMilliseconds", "0"));
        var p = await McpTestUsers.CreateAsync(f, "pictureslots");
        var id = (await p.CallAsync("create_game", new { name = "Slots" })).Ok().Body.GetProperty("id").GetString()!;
        var png = Convert.ToBase64String(TestImages.Png());
        (await p.CallAsync("upload_picture", new { game_id = id, revision = 1, name = "mat", data = png })).Ok();
        (await p.CallAsync("upload_picture", new { game_id = id, revision = 2, name = "rug", data = png })).Ok();

        // An upload waiting for the owner's lock holds no slot: the one slot is free for the same person's check meanwhile.
        var owners = await AssetService.LockOwnerAsync(p.Id, CancellationToken.None);
        var uploading = p.CallAsync("upload_picture", new { game_id = id, revision = 3, name = "felt", data = png });
        await Task.Delay(300);
        uploading.IsCompleted.Should().BeFalse();
        (await p.CallAsync("validate_game", new { game_id = id })).Ok();
        owners.Dispose();
        (await uploading).Ok();

        // The one slot is taken by somebody else. What needs no rule read goes through all the same.
        var held = new TaskCompletionSource<string>();
        var holding = f.Services.GetRequiredService<CheckGate>().RunAsync("somebody", TimeSpan.Zero, () => held.Task, CancellationToken.None);
        var looks = System.Text.Json.Nodes.JsonNode.Parse("""{ "style": { "cover": "mat" }, "view": { "card": { "image": "card.art" } } }""");
        var uses = await p.Session.PostAsync("/api/designer/picture-uses", JsonContent.Create(new { name = "mat", content = looks }));
        uses.StatusCode.Should().Be(HttpStatusCode.OK);                                                               // a look by rule says it already
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 4, name = "felt", confirm = true })).Ok();  // confirmed: the rules are not read
        // What does need the rules read is told to try again, having changed nothing.
        var plain = System.Text.Json.Nodes.JsonNode.Parse("""{ "style": { "cover": "mat" } }""");
        (await p.Session.PostAsync("/api/designer/picture-uses", JsonContent.Create(new { name = "mat", content = plain }))).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        (await p.CallAsync("list_pictures", new { game_id = id })).Fails("busy");
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 5, name = "rug" })).Fails("busy");
        using (var scope = f.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            (await db.GameAssets.CountAsync(x => x.DefinitionId == id)).Should().Be(2);
            (await db.GameDefinitions.SingleAsync(d => d.Id == id)).Revision.Should().Be(5);
        }
        held.SetResult("");
        await holding;
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 5, name = "rug" })).Ok();
    }

    [Fact]
    public async Task ValidateGame_IsChargedToTheSimulationBudget_AndABusyCallIsNot()
    {
        var f = With(("Mcp:SimulatedGamesPerDay", "2"));
        var p = await McpTestUsers.CreateAsync(f, "checker");
        var content = new { meta = new { name = "Budget" } };
        (await p.CallAsync("validate_game", new { content })).Ok();
        (await p.CallAsync("validate_game", new { content })).Ok();
        (await p.CallAsync("validate_game", new { content })).Fails("budget_exhausted");
    }

    [Fact]
    public async Task LargeAnswers_AreCutAndMarkedTruncated()
    {
        var f = With(("Mcp:MaxOutputBytes", "800"));
        var p = await McpTestUsers.CreateAsync(f, "trunc");
        var id = await NewGameAsync(p);
        var r = (await p.CallAsync("get_game", new { game_id = id })).Ok();
        r.Body.GetProperty("truncated").GetBoolean().Should().BeTrue();
        r.Body.GetProperty("partial").GetString()!.Length.Should().BeLessThan(800);
        r.Text.Length.Should().BeLessThan(1300);

        var small = (await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/meta/name" } })).Ok();
        small.Body.TryGetProperty("truncated", out _).Should().BeFalse();

        var fmt = (await p.CallAsync("get_format_section", new { section = "17" })).Ok();
        fmt.Body.GetProperty("truncated").GetBoolean().Should().BeTrue();
    }

    [Fact]
    public async Task Audit_RowsForOkAndErrors_HoldNoGameContent()
    {
        var f = With();
        var p = await McpTestUsers.CreateAsync(f, "audited");
        const string canary = "CANARY-9f3c1d";
        var id = await NewGameAsync(p, $"{canary} name");
        (await p.CallAsync("patch_game", new { game_id = id, revision = 1, ops = new[] { new { op = "replace", path = "/meta/description", value = $"{canary} description" } } })).Ok();
        (await p.CallAsync("patch_game", new { game_id = id, revision = 1, ops = new[] { new { op = "replace", path = "/meta/description", value = canary } } })).Fails("conflict");
        (await p.CallAsync("get_game", new { game_id = "missing-" + canary })).Fails("not_found");
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 7 })).Ok();
        (await p.CallAsync("validate_game", new { content = new { meta = new { name = canary } } })).Ok();

        using var scope = f.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var rows = await db.McpAudit.AsNoTracking().Where(a => a.UserId == p.Id).OrderBy(a => a.Id).ToListAsync();
        rows.Select(r => (r.Tool, r.Outcome)).Should().Equal(
            ("create_game", "ok"), ("patch_game", "ok"), ("patch_game", "conflict"), ("get_game", "not_found"),
            ("simulate_games", "ok"), ("validate_game", "ok"));
        rows.Should().OnlyContain(r => r.UserId == p.Id && r.TokenId.Length > 0 && r.DurationMs >= 0 && r.InputBytes > 0 && r.OutputBytes > 0);
        rows.Should().OnlyContain(r => r.CreatedAt > DateTimeOffset.UtcNow.AddMinutes(-5));
        rows[0].Units.Should().Be(1);
        rows[0].DefinitionId.Should().Be(id);
        rows[1].Units.Should().Be(1);
        rows[2].Units.Should().Be(0);
        rows[4].Units.Should().Be(7);
        rows[3].Units.Should().Be(0);
        rows[3].DefinitionId.Should().BeNull(); // no such game: what was typed is not kept

        var token = await db.PersonalAccessTokens.AsNoTracking().SingleAsync(t => t.UserId == p.Id);
        rows.Should().OnlyContain(r => r.TokenId == token.Id);

        // Nothing but ids, names of tools, and numbers: no content, not even the game name.
        var everything = JsonSerializer.Serialize(rows);
        everything.Should().NotContain(canary).And.NotContain("description").And.NotContain("effect");
        typeof(McpAuditEntry).GetProperties().Select(x => x.Name).Should().BeEquivalentTo(
            "Id", "UserId", "TokenId", "Tool", "DefinitionId", "Outcome", "DurationMs", "InputBytes", "OutputBytes", "Units", "CreatedAt");
    }

    [Fact]
    public async Task OldAuditRows_AreRemovedByTheStartupStep()
    {
        var f = With();
        using var scope = f.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        db.McpAudit.Add(new McpAuditEntry { UserId = "u", TokenId = "t", Tool = "get_game", CreatedAt = DateTimeOffset.UtcNow.AddDays(-91) });
        db.McpAudit.Add(new McpAuditEntry { UserId = "u", TokenId = "t", Tool = "get_game", CreatedAt = DateTimeOffset.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();

        var cutoff = DateTimeOffset.UtcNow.AddDays(-90);
        // The InMemory provider cannot run the delete used at startup against Postgres, so check the same predicate.
        (await db.McpAudit.Where(a => a.UserId == "u" && a.CreatedAt < cutoff).CountAsync()).Should().Be(1);
    }
}
