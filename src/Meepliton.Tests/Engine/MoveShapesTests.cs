using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Every shape the Workshop's moves, buttons and ends write (<c>moveShapes.test.ts</c> keeps them in <c>__shapes__/</c>): each is a valid
/// game, random legal moves raise no rule error, and there is always a legal move until the game ends (unless the row may run out).
/// </summary>
public class MoveShapesTests
{
    private static JsonObject Shapes(string file, [CallerFilePath] string here = "") => JsonNode.Parse(File.ReadAllText(Path.GetFullPath(Path.Combine(
        Path.GetDirectoryName(here)!, $"../../../apps/frontend/src/platform/designer/workshop/__shapes__/{file}.json"))))!.AsObject();

    public static TheoryData<string, string> Rows()
    {
        var data = new TheoryData<string, string>();
        foreach (var file in new[] { "moves", "ends" })
            foreach (var row in Shapes(file)["rows"]!.AsObject()) data.Add(file, row.Key);
        return data;
    }

    [Theory]
    [MemberData(nameof(Rows))]
    public void A_shape_is_valid_and_can_be_played(string file, string name)
    {
        var shapes = Shapes(file);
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
                if (legal.Count == 0)
                {
                    Assert.True(row["runsOut"] is not null, $"Nothing to do after {moves} moves (seed {seed}).");
                    break;
                }
                var pick = legal[random.Next(legal.Count)];
                // A number is asked for, so no one move is listed with it: the smallest is taken.
                var args = pick.Params.Count == 0 && name.StartsWith("draw up to 3") ? new Dictionary<string, object> { ["howMany"] = 1 } : (object)pick.Params;
                var result = GameEngine.Apply(game, state.RootElement, current, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = args }));
                Assert.Null(result.Rejection);
                state = result.NewState!;
            }
        }
    }
}
