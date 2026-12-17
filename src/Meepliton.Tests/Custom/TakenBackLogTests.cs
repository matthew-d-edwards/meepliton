using System.Text.Json;
using Meepliton.Api.Endpoints;
using Xunit;

namespace Meepliton.Tests.Custom;

/// <summary>The room action log hides moves a player took back (format reference, 20.2).</summary>
public class TakenBackLogTests
{
    private static JsonDocument Act(string json) => JsonDocument.Parse(json);

    [Fact]
    public void Each_take_back_cancels_the_same_players_latest_standing_move_and_is_itself_hidden()
    {
        var entries = new List<(long, string, JsonDocument)>
        {
            (1, "a", Act("""{"type":"slide","params":{}}""")),
            (2, "a", Act("""{"type":"slide","params":{}}""")),
            (3, "b", Act("""{"type":"slide","params":{}}""")),
            (4, "a", Act("""{"type":"$undo"}""")),
            (5, "a", Act("""{"type":"$answer","params":{"prompt":"pr1","choice":"back"}}""")),
            (6, "a", Act("""{"type":"pass","params":{}}""")),
        };
        var back = RoomEndpoints.TakenBack(entries);
        Assert.Equal(new long[] { 1, 2, 4, 5 }, back.OrderBy(x => x).ToArray());
    }

    [Fact]
    public void A_confirmed_move_is_two_rows_and_one_take_back_hides_both()
    {
        var entries = new List<(long, string, JsonDocument)>
        {
            (1, "a", Act("""{"type":"slide","params":{}}""")),
            (2, "a", Act("""{"type":"$answer","params":{"prompt":"pr1","choice":"yes"}}""")),
            (3, "a", Act("""{"type":"$undo"}""")),
            (4, "a", Act("""{"type":"pass","params":{}}""")),
        };
        Assert.Equal(new long[] { 1, 2, 3 }, RoomEndpoints.TakenBack(entries).OrderBy(x => x).ToArray());
    }
}
