namespace Meepliton.Engine;

/// <summary>Zone keys of board spaces: <c>"&lt;boardId&gt;@&lt;row&gt;,&lt;col&gt;"</c>.</summary>
internal static class SpaceInfo
{
    public static string Key(string boardId, int row, int col) => $"{boardId}@{row},{col}";

    public static bool TryParse(GameModel model, string key, out BoardDef? board, out int row, out int col)
    {
        board = null;
        row = col = 0;
        var at = key.IndexOf('@');
        var comma = key.IndexOf(',');
        if (at < 0 || comma < at) return false;
        if (!model.BoardById.TryGetValue(key[..at], out board)) return false;
        if (!int.TryParse(key.AsSpan(at + 1, comma - at - 1), out row) || !int.TryParse(key.AsSpan(comma + 1), out col)) return false;
        return row >= 0 && row < board.Rows && col >= 0 && col < board.Cols;
    }
}
