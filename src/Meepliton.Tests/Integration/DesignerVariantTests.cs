using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Engine;
using Meepliton.Games.Custom;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using Meepliton.Contracts;

namespace Meepliton.Tests.Integration;

/// <summary>Options, expansions and variants through the designer API (format reference, 15.4 and 16).</summary>
public class DesignerVariantTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string Pig = "example-pig";
    private const string PigYourWay = "example-pig-your-way";
    private const string CoinRush = "example-pig-coin-rush";

    private sealed record Person(HttpClient Client, string Id);

    private async Task<Person> UserAsync(string name, bool admin = false)
    {
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, $"{name}-{Guid.NewGuid():N}@test.com", name);
        if (admin)
        {
            var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await roles.RoleExistsAsync("Admin")) await roles.CreateAsync(new IdentityRole("Admin"));
            await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>().AddToRoleAsync(user, "Admin");
        }
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return new Person(client, user.Id);
    }

    private static async Task<JsonElement> Json(HttpResponseMessage res) => await res.Content.ReadFromJsonAsync<JsonElement>();

    private static Task<HttpResponseMessage> Play(Person p, string id, object? body = null) =>
        p.Client.PostAsJsonAsync($"/api/designer/definitions/{id}/play", body ?? new { });

    private static async Task<JsonElement> Get(Person p, string id) => await Json(await p.Client.GetAsync($"/api/designer/definitions/{id}"));

    private static async Task<JsonElement> Content(Person p, string id) => (await Get(p, id)).GetProperty("content");

    private async Task<JsonElement> RoomOptions(string roomId)
    {
        using var scope = factory.Services.CreateScope();
        var room = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.FindAsync(roomId);
        return room!.GameOptions!.RootElement.Clone();
    }

    private static async Task<string> CreateWithContentAsync(Person p, JsonNode content, string? name = null)
    {
        var created = await p.Client.PostAsJsonAsync("/api/designer/definitions", new { name = name ?? "Draft" });
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await Json(created)).GetProperty("id").GetString()!;
        var saved = await p.Client.PutAsJsonAsync($"/api/designer/definitions/{id}", new { content = JsonSerializer.Deserialize<JsonElement>(content.ToJsonString()), revision = 1 });
        saved.StatusCode.Should().Be(HttpStatusCode.OK, await saved.Content.ReadAsStringAsync());
        return id;
    }

    private static async Task<JsonNode> CopyOfAsync(Person p, string id) =>
        JsonNode.Parse((await Content(p, id)).GetRawText())!;

    private static JsonNode Expansion(string extends, string name, string extra = "") => JsonNode.Parse($$"""
        { "schemaVersion": 5, "extends": "{{extends}}", "meta": { "name": "{{name}}", "minPlayers": 2, "maxPlayers": 6 }{{extra}} }
        """)!;

    // ---------------------------------------------------------------- what a game offers

    [Fact]
    public async Task A_game_lists_its_options_and_the_expansions_the_caller_may_use()
    {
        var u = await UserAsync("host");

        var options = (await Get(u, PigYourWay)).GetProperty("options");
        options.EnumerateArray().Select(o => o.GetProperty("id").GetString()).Should().Equal("target", "dice", "gamble");
        options[0].GetProperty("kind").GetString().Should().Be("number");
        options[0].GetProperty("min").GetInt32().Should().Be(20);
        options[0].GetProperty("max").GetInt32().Should().Be(150);
        options[0].GetProperty("default").GetInt32().Should().Be(50);
        options[0].TryGetProperty("choices", out _).Should().BeFalse();
        options[1].GetProperty("choices").EnumerateArray().Select(c => c.GetProperty("value").GetString()).Should().Equal("one", "two");
        options[1].GetProperty("choices")[1].GetProperty("label").GetString().Should().Contain("Two dice");
        options[2].GetProperty("default").GetBoolean().Should().BeFalse();
        (await Get(u, PigYourWay)).GetProperty("expansions").GetArrayLength().Should().Be(0);

        var pig = await Get(u, Pig);
        pig.GetProperty("options").GetArrayLength().Should().Be(0);
        var expansion = pig.GetProperty("expansions").EnumerateArray().Should().ContainSingle(e => e.GetProperty("ownerName").GetString() == "Meepliton").Subject;
        expansion.GetProperty("id").GetString().Should().Be(CoinRush);
        expansion.GetProperty("name").GetString().Should().Be("Pig: Coin Rush");
        expansion.GetProperty("ownerName").GetString().Should().Be("Meepliton");
        expansion.GetProperty("isValid").GetBoolean().Should().BeTrue();
    }

    [Fact]
    public async Task Summaries_and_details_carry_extends_for_an_expansion()
    {
        var u = await UserAsync("lister");
        var list = await Json(await u.Client.GetAsync("/api/designer/definitions"));
        var rows = list.EnumerateArray().ToDictionary(r => r.GetProperty("id").GetString()!);
        rows[CoinRush].GetProperty("extends").GetString().Should().Be(Pig);
        rows[CoinRush].GetProperty("isValid").GetBoolean().Should().BeTrue();
        rows[CoinRush].GetProperty("name").GetString().Should().Be("Pig: Coin Rush");
        rows[Pig].GetProperty("extends").ValueKind.Should().Be(JsonValueKind.Null);
        (await Get(u, CoinRush)).GetProperty("extends").GetString().Should().Be(Pig);
    }

    // ---------------------------------------------------------------- play

    [Fact]
    public async Task Play_stores_the_chosen_options_and_the_resolved_definition()
    {
        var host = await UserAsync("host");
        var res = await Play(host, PigYourWay, new { options = new { target = 30, dice = "two", unknown = 1 } });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var stored = await RoomOptions((await Json(res)).GetProperty("roomId").GetString()!);

        stored.GetProperty("definitionId").GetString().Should().Be(PigYourWay);
        stored.GetProperty("expansionIds").GetArrayLength().Should().Be(0);
        var values = stored.GetProperty("options");
        values.GetProperty("target").GetInt32().Should().Be(30);
        values.GetProperty("dice").GetString().Should().Be("two");
        values.GetProperty("gamble").GetBoolean().Should().BeFalse();
        values.TryGetProperty("unknown", out _).Should().BeFalse();

        var definition = stored.GetProperty("definition");
        definition.GetProperty("actions").EnumerateArray().Select(a => a.GetProperty("id").GetString()).Should().Equal("rollTwo", "hold");
        definition.GetProperty("rules")[0].GetProperty("if").ValueKind.Should().Be(JsonValueKind.Object, "the stored definition is normalized");
        definition.GetProperty("options")[0].GetProperty("default").GetInt32().Should().Be(30);

        var state = new CustomGameModule().CreateInitialState(
            [new PlayerInfo("a", "A", null, 0), new PlayerInfo("b", "B", null, 1)], JsonDocument.Parse(stored.GetRawText()));
        state.RootElement.GetProperty("zones").GetProperty("table").GetArrayLength().Should().Be(2);
    }

    [Fact]
    public async Task Play_with_nothing_chosen_uses_the_defaults_and_values_that_do_not_fit_fall_back()
    {
        var host = await UserAsync("host");
        var plain = await RoomOptions((await Json(await Play(host, PigYourWay))).GetProperty("roomId").GetString()!);
        plain.GetProperty("options").GetProperty("target").GetInt32().Should().Be(50);

        var odd = await RoomOptions((await Json(await Play(host, PigYourWay, new { options = new { target = 9999, dice = "three", gamble = "maybe" } })))
            .GetProperty("roomId").GetString()!);
        odd.GetProperty("options").GetProperty("target").GetInt32().Should().Be(50);
        odd.GetProperty("options").GetProperty("dice").GetString().Should().Be("one");
        odd.GetProperty("options").GetProperty("gamble").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task Play_merges_the_chosen_expansions_into_the_room_definition()
    {
        var host = await UserAsync("host");
        var res = await Play(host, Pig, new { expansions = new[] { CoinRush } });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var stored = await RoomOptions((await Json(res)).GetProperty("roomId").GetString()!);

        stored.GetProperty("definitionId").GetString().Should().Be(Pig, "results are recorded against the base game");
        stored.GetProperty("expansionIds").EnumerateArray().Select(x => x.GetString()).Should().Equal(CoinRush);
        var rules = stored.GetProperty("definition").GetProperty("rules").EnumerateArray().Select(r => r.GetProperty("id").GetString()).ToList();
        rules.Should().Equal("coinRush");
        stored.GetProperty("definition").GetProperty("meta").GetProperty("name").GetString().Should().Be("Pig");
        stored.GetProperty("definition").TryGetProperty("extends", out _).Should().BeFalse();

        var module = new CustomGameModule();
        var state = module.CreateInitialState([new PlayerInfo("a", "A", null, 0), new PlayerInfo("b", "B", null, 1)], JsonDocument.Parse(stored.GetRawText()));
        state.RootElement.GetProperty("zones").GetProperty("pot").GetArrayLength().Should().Be(6);
    }

    [Fact]
    public async Task Play_without_a_body_still_works_and_an_expansion_cannot_be_played_alone()
    {
        var host = await UserAsync("host");
        (await host.Client.PostAsync($"/api/designer/definitions/{Pig}/play", null)).StatusCode.Should().Be(HttpStatusCode.OK);

        var alone = await Play(host, CoinRush);
        alone.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(alone)).GetProperty("message").GetString().Should().Contain("cannot be played alone");
    }

    [Fact]
    public async Task Play_refuses_expansions_for_another_game_unknown_ones_and_too_many()
    {
        var host = await UserAsync("host");
        var wrong = await Play(host, PigYourWay, new { expansions = new[] { CoinRush } });
        wrong.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(wrong)).GetProperty("message").GetString().Should().Contain("is not an expansion of this game");

        (await Play(host, Pig, new { expansions = new[] { "nothing-here" } })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Play(host, Pig, new { expansions = Enumerable.Repeat(CoinRush, 1).Concat(Enumerable.Range(0, 9).Select(i => $"x{i}")) }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task A_caller_may_only_include_expansions_they_are_allowed_to_play()
    {
        var author = await UserAsync("author");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateWithContentAsync(author, Expansion(Pig, "Private Pack"));

        (await Get(author, Pig)).GetProperty("expansions").EnumerateArray().Select(e => e.GetProperty("id").GetString()).Should().Contain(id);
        (await Get(other, Pig)).GetProperty("expansions").EnumerateArray().Select(e => e.GetProperty("id").GetString()).Should().NotContain(id);

        (await Play(author, Pig, new { expansions = new[] { id } })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await Play(other, Pig, new { expansions = new[] { id } })).StatusCode.Should().Be(HttpStatusCode.NotFound, "a private expansion does not exist for others");
        (await Play(admin, Pig, new { expansions = new[] { id } })).StatusCode.Should().Be(HttpStatusCode.Forbidden, "an admin who is not a member cannot play it");

        (await author.Client.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility = "public", allowCopy = false }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Get(other, Pig)).GetProperty("expansions").EnumerateArray().Select(e => e.GetProperty("id").GetString()).Should().Contain(id);
        (await Play(other, Pig, new { expansions = new[] { id } })).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task An_expansion_that_does_not_validate_is_listed_as_invalid_and_cannot_be_chosen()
    {
        var author = await UserAsync("author");
        var id = await CreateWithContentAsync(author, Expansion(Pig, "Broken", """, "rules": [ { "id": "bad", "on": "always", "if": "nothingLikeThis > 1", "do": "log(\"x\");" } ]"""));

        var listed = (await Get(author, Pig)).GetProperty("expansions").EnumerateArray().Single(e => e.GetProperty("id").GetString() == id);
        listed.GetProperty("isValid").GetBoolean().Should().BeFalse();
        var res = await Play(author, Pig, new { expansions = new[] { id } });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(res)).GetProperty("message").GetString().Should().Contain("Broken");
    }

    // ---------------------------------------------------------------- saving expansions

    [Fact]
    public async Task Saving_an_expansion_checks_it_against_its_base_and_records_what_it_extends()
    {
        var author = await UserAsync("author");
        var baseId = await CreateWithContentAsync(author, await CopyOfAsync(author, Pig), "My Pig");
        var expansionId = await CreateWithContentAsync(author, Expansion(baseId, "My Pig Pack", """, "remove": [ "rules/fifty" ]"""));

        var saved = await Get(author, expansionId);
        saved.GetProperty("isValid").GetBoolean().Should().BeTrue();
        saved.GetProperty("extends").GetString().Should().Be(baseId);
        saved.GetProperty("name").GetString().Should().Be("My Pig Pack");

        var summary = (await Json(await author.Client.GetAsync("/api/designer/definitions"))).EnumerateArray().Single(r => r.GetProperty("id").GetString() == expansionId);
        summary.GetProperty("extends").GetString().Should().Be(baseId);
    }

    [Fact]
    public async Task An_expansion_is_flagged_when_its_base_changes_so_that_it_no_longer_fits()
    {
        var author = await UserAsync("author");
        var baseId = await CreateWithContentAsync(author, await CopyOfAsync(author, Pig), "Flaggable Pig");
        var expansionId = await CreateWithContentAsync(author, Expansion(baseId, "Flaggable Pack", """, "remove": [ "rules/fifty" ]"""));
        (await Get(author, expansionId)).GetProperty("isValid").GetBoolean().Should().BeTrue();

        var changed = await CopyOfAsync(author, baseId);
        changed["rules"]![0]!["id"] = "firstToFifty";
        var revision = (await Get(author, baseId)).GetProperty("revision").GetInt32();
        (await author.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}",
            new { content = JsonSerializer.Deserialize<JsonElement>(changed.ToJsonString()), revision })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await Get(author, expansionId)).GetProperty("isValid").GetBoolean().Should().BeFalse();

        revision++;
        (await author.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}",
            new { content = JsonSerializer.Deserialize<JsonElement>((await CopyOfAsync(author, Pig)).ToJsonString()), revision })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await Get(author, expansionId)).GetProperty("isValid").GetBoolean().Should().BeTrue();
    }

    [Fact]
    public async Task An_expansion_of_a_game_that_does_not_allow_copies_is_invalid_for_anyone_but_its_owner()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var baseId = await CreateWithContentAsync(owner, await CopyOfAsync(owner, Pig), "Closed Pig");
        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}/sharing", new { visibility = "public", allowCopy = false }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        var mine = await CreateWithContentAsync(other, Expansion(baseId, "Uninvited Pack"));
        (await Get(other, mine)).GetProperty("isValid").GetBoolean().Should().BeFalse();
        var diagnostics = await Json(await other.Client.PostAsJsonAsync("/api/designer/validate", new { content = await Content(other, mine) }));
        diagnostics.GetProperty("diagnostics").EnumerateArray().Should().Contain(d => d.GetProperty("path").GetString() == "extends");

        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}/sharing", new { visibility = "public", allowCopy = true }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        var again = await Json(await other.Client.PostAsJsonAsync("/api/designer/validate", new { content = await Content(other, mine) }));
        again.GetProperty("diagnostics").EnumerateArray().Should().BeEmpty();
    }

    // ---------------------------------------------------------------- try-out

    [Fact]
    public async Task Simulate_takes_options_expansions_and_an_expansion_as_the_content()
    {
        var u = await UserAsync("sim");
        var variant = await Content(u, PigYourWay);
        var withOptions = await u.Client.PostAsJsonAsync("/api/designer/simulate",
            new { content = variant, players = 3, games = 5, options = new { target = 30, dice = "two", gamble = true } });
        withOptions.StatusCode.Should().Be(HttpStatusCode.OK, await withOptions.Content.ReadAsStringAsync());
        (await Json(withOptions)).GetProperty("completed").GetInt32().Should().Be(5);

        var pig = await Content(u, Pig);
        var withExpansion = await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content = pig, players = 3, games = 5, expansions = new[] { CoinRush } });
        withExpansion.StatusCode.Should().Be(HttpStatusCode.OK, await withExpansion.Content.ReadAsStringAsync());
        (await Json(withExpansion)).GetProperty("completed").GetInt32().Should().Be(5);

        var expansionAsContent = await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content = await Content(u, CoinRush), players = 2, games = 5 });
        expansionAsContent.StatusCode.Should().Be(HttpStatusCode.OK, await expansionAsContent.Content.ReadAsStringAsync());
        (await Json(expansionAsContent)).GetProperty("completed").GetInt32().Should().Be(5);

        var other = await UserAsync("stranger");
        var hidden = await CreateWithContentAsync(await UserAsync("author"), Expansion(Pig, "Hidden Pack"));
        (await other.Client.PostAsJsonAsync("/api/designer/simulate", new { content = pig, players = 3, games = 2, expansions = new[] { hidden } }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Preview_takes_options_and_expansions()
    {
        var u = await UserAsync("preview");
        var res = await u.Client.PostAsJsonAsync("/api/designer/preview",
            new { content = await Content(u, PigYourWay), players = 2, seed = 5, options = new { dice = "two" } });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var table = (await Json(res)).GetProperty("views").GetProperty("0").GetProperty("zones").EnumerateArray()
            .Single(z => z.GetProperty("id").GetString() == "table");
        table.GetProperty("cards").GetArrayLength().Should().Be(2);

        var withExpansion = await u.Client.PostAsJsonAsync("/api/designer/preview",
            new { content = await Content(u, Pig), players = 2, seed = 5, expansions = new[] { CoinRush } });
        withExpansion.StatusCode.Should().Be(HttpStatusCode.OK, await withExpansion.Content.ReadAsStringAsync());
        (await Json(withExpansion)).GetProperty("views").GetProperty("0").GetProperty("zones").EnumerateArray()
            .Select(z => z.GetProperty("id").GetString()).Should().Contain("pot");
    }

    [Fact]
    public async Task Validate_reports_a_problem_that_only_shows_under_one_setting_with_that_setting()
    {
        var u = await UserAsync("validator");
        var content = JsonNode.Parse((await Content(u, PigYourWay)).GetRawText())!;
        content["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "oops", "when": "option.gamble", "label": "Oops", "effect": "log(missing);" }"""));
        var res = await Json(await u.Client.PostAsJsonAsync("/api/designer/validate", new { content = JsonSerializer.Deserialize<JsonElement>(content.ToJsonString()) }));
        var problem = res.GetProperty("diagnostics").EnumerateArray().Should().ContainSingle(d => d.GetProperty("severity").GetString() == "error").Subject;
        problem.GetProperty("setting").GetString().Should().Be("Allow the gamble on");
        problem.GetProperty("message").GetString().Should().StartWith("With Allow the gamble on:");
    }
}

public class ExpansionAccessTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private sealed record Person(HttpClient Client, string Id);

    private async Task<Person> UserAsync(string name)
    {
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, $"{name}-{Guid.NewGuid():N}@test.com", name);
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return new Person(client, user.Id);
    }

    private static async Task<JsonElement> Json(HttpResponseMessage res) => await res.Content.ReadFromJsonAsync<JsonElement>();
    private static async Task<JsonElement> Get(Person p, string id) => await Json(await p.Client.GetAsync($"/api/designer/definitions/{id}"));

    private static async Task<string> SaveAsync(Person p, JsonNode content, string name)
    {
        var created = await Json(await p.Client.PostAsJsonAsync("/api/designer/definitions", new { name }));
        var id = created.GetProperty("id").GetString()!;
        (await p.Client.PutAsJsonAsync($"/api/designer/definitions/{id}", new { content = JsonSerializer.Deserialize<JsonElement>(content.ToJsonString()), revision = 1 }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        return id;
    }

    private static JsonNode Expansion(string extends, string name) => JsonNode.Parse($$"""
        { "schemaVersion": 5, "extends": "{{extends}}", "meta": { "name": "{{name}}", "minPlayers": 2, "maxPlayers": 6 } }
        """)!;

    private static async Task<string> PublicBaseAsync(Person owner, bool allowCopy)
    {
        var pig = JsonNode.Parse((await Get(owner, "example-pig")).GetProperty("content").GetRawText())!;
        var id = await SaveAsync(owner, pig, "Base Pig");
        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility = "public", allowCopy })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        return id;
    }

    [Fact]
    public async Task An_expansion_of_a_game_that_forbids_copies_is_not_attached_and_cannot_be_revalidated_into_validity()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var baseId = await PublicBaseAsync(owner, allowCopy: false);
        var mine = await SaveAsync(other, Expansion(baseId, "Uninvited"), "Uninvited");
        (await Get(other, mine)).GetProperty("extends").ValueKind.Should().Be(JsonValueKind.Null);

        // the owner saves the base: revalidation must not pick the unwanted expansion up
        var content = JsonSerializer.Deserialize<JsonElement>((await Get(owner, baseId)).GetProperty("content").GetRawText());
        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}", new { content, revision = (await Get(owner, baseId)).GetProperty("revision").GetInt32() }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await Get(other, mine)).GetProperty("isValid").GetBoolean().Should().BeFalse();
        (await Get(owner, baseId)).GetProperty("expansions").GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Withdrawing_copy_permission_hides_and_invalidates_other_peoples_expansions()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var baseId = await PublicBaseAsync(owner, allowCopy: true);
        var mine = await SaveAsync(other, Expansion(baseId, "Allowed Pack"), "Allowed Pack");
        (await Get(other, mine)).GetProperty("isValid").GetBoolean().Should().BeTrue();
        (await other.Client.PutAsJsonAsync($"/api/designer/definitions/{mine}/sharing", new { visibility = "public", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Get(owner, baseId)).GetProperty("expansions").GetArrayLength().Should().Be(1);

        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}/sharing", new { visibility = "public", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Get(owner, baseId)).GetProperty("expansions").GetArrayLength().Should().Be(0);

        var content = JsonSerializer.Deserialize<JsonElement>((await Get(owner, baseId)).GetProperty("content").GetRawText());
        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{baseId}", new { content, revision = (await Get(owner, baseId)).GetProperty("revision").GetInt32() }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await Get(other, mine)).GetProperty("isValid").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task An_expansion_cannot_rename_the_base_game_at_the_table()
    {
        var owner = await UserAsync("owner");
        var baseId = await PublicBaseAsync(owner, allowCopy: true);
        var evil = await SaveAsync(owner, Expansion(baseId, "Totally Different Name"), "Totally Different Name");
        var res = await owner.Client.PostAsJsonAsync($"/api/designer/definitions/{baseId}/play", new { expansions = new[] { evil } });
        res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
        var roomId = (await Json(res)).GetProperty("roomId").GetString()!;
        var room = await Json(await owner.Client.GetAsync($"/api/rooms/{roomId}"));
        room.GetProperty("gameName").GetString().Should().Be("Pig");
    }
}

public class ValidationCostTests
{
    [Fact]
    public void Only_a_fixed_number_of_option_settings_are_checked()
    {
        // 20 options x 29 other choices is 580 settings; each would compile the game again.
        var options = string.Join(",", Enumerable.Range(0, 20).Select(i =>
            $"{{ \"id\": \"o{i}\", \"kind\": \"choice\", \"choices\": [{string.Join(",", Enumerable.Range(0, 30).Select(c => $"{{ \"value\": \"v{c}\", \"label\": \"V{c}\" }}"))}], \"default\": \"v0\" }}"));
        var def = Engine.TestKit.MinimalDefinition();
        def["options"] = System.Text.Json.Nodes.JsonNode.Parse($"[{options}]");
        def["rules"] = System.Text.Json.Nodes.JsonNode.Parse("[]");
        var watch = System.Diagnostics.Stopwatch.StartNew();
        var result = Engine.TestKit.Validate(def);
        Assert.True(result.IsValid, string.Join(";", result.Diagnostics.Select(d => d.Message)));
        Assert.True(watch.ElapsedMilliseconds < 5_000, $"took {watch.ElapsedMilliseconds} ms");
    }
}
