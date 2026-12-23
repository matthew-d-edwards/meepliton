using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Every shape the Workshop's move blocks write (<c>moveShapes.test.ts</c> keeps them in <c>__shapes__/moves.json</c>): each is a valid
/// game and random legal moves raise no rule error. Most have no end, so they are not asked to finish.
/// </summary>
public class MoveShapesTests
{
    private static JsonObject Shapes([CallerFilePath] string here = "") => JsonNode.Parse(File.ReadAllText(Path.GetFullPath(Path.Combine(
        Path.GetDirectoryName(here)!, "../../../apps/frontend/src/platform/designer/workshop/__shapes__/moves.json"))))!.AsObject();

    public static TheoryData<string> Rows() => new(Shapes()["rows"]!.AsObject().Select(r => r.Key));

    [Theory]
    [MemberData(nameof(Rows))]
    public void A_shape_is_valid_and_can_be_played(string name)
    {
        var shapes = Shapes();
        var row = shapes["rows"]![name]!;
        var definition = shapes["bases"]![row["base"]!.GetValue<string>()]!.DeepClone().AsObject();
        foreach (var list in new[] { "actions", "functions", "vars", "rules" })
        {
            if (definition[list] is not JsonArray into) definition[list] = into = [];
            foreach (var item in row[list]!.AsArray()) into.Add(item!.DeepClone());
        }
        var allowed = definition["phases"]![0]!["actions"]!.AsArray();
        foreach (var action in row["actions"]!.AsArray()) allowed.Add(action!["id"]!.GetValue<string>());

        Assert.DoesNotContain(TestKit.Validate(definition).Diagnostics, d => d.Severity == Diagnostic.Error);
        var game = TestKit.Compile(definition.ToJsonString());
        for (var seed = 1; seed <= 5; seed++)
        {
            var random = new Random(seed);
            var state = TestKit.Start(game, 2, (ulong)seed);
            for (var moves = 0; moves < 30 && state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; moves++)
            {
                var current = state.RootElement.GetProperty("current").GetString()!;
                var legal = GameEngine.GetLegalActions(game, state.RootElement, current);
                if (legal.Count == 0) break;
                var pick = legal[random.Next(legal.Count)];
                // A number is asked for, so no one move is listed with it: the smallest is taken.
                var args = pick.Params.Count == 0 && name.StartsWith("draw up to 3") && pick.Type == "draw" ? new Dictionary<string, object> { ["howMany"] = 1 } : (object)pick.Params;
                var result = GameEngine.Apply(game, state.RootElement, current, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = args }));
                Assert.Null(result.Rejection);
                state = result.NewState!;
            }
        }
    }
}
