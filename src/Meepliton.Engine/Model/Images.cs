using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>A grid of equal pictures in one uploaded image (format reference, 19.1).</summary>
/// <param name="Gap">Pixels between cells in the source image.</param>
/// <param name="Margin">Pixels around the whole grid in the source image.</param>
/// <param name="Names">Names for cells 0, 1, 2, ...; cells past the end of the list are addressed by number.</param>
internal sealed record SheetDef(int Cols, int Rows, int Gap = 0, int Margin = 0, IReadOnlyList<string>? Names = null)
{
    public const int MaxSide = 40;
    public const int MaxCells = 400;

    public int Cells => Cols * Rows;

    /// <summary>The cell a text names: its number, or one of the cell names. Null when there is no such cell.</summary>
    public int? CellOf(string text)
    {
        if (text.Length > 0 && text.All(char.IsAsciiDigit))
            return int.TryParse(text, out var n) && n < Cells ? n : null;
        var at = Names is null ? -1 : Names.ToList().IndexOf(text);
        return at >= 0 && at < Cells ? at : null;
    }
}

/// <summary>Where one picture sits in its sheet.</summary>
/// <param name="Width">The whole sheet image's width in pixels; sent only with a gap or margin, and only when the manifest knows it.</param>
internal sealed record CellRef(int Col, int Row, int Cols, int Rows, int Gap, int Margin, int Width = 0, int Height = 0);

/// <summary>An image as the client receives it: the asset id, and the cell of the sheet when it is one picture of many.</summary>
internal sealed record ImageRef(string Id, CellRef? Cell = null)
{
    public void Write(Utf8JsonWriter w, string name)
    {
        w.WriteStartObject(name);
        w.WriteString("id", Id);
        if (Cell is { } c)
        {
            w.WriteStartObject("cell");
            w.WriteNumber("col", c.Col);
            w.WriteNumber("row", c.Row);
            w.WriteNumber("cols", c.Cols);
            w.WriteNumber("rows", c.Rows);
            w.WriteNumber("gap", c.Gap);
            w.WriteNumber("margin", c.Margin);
            if ((c.Gap != 0 || c.Margin != 0) && c.Width > 0)
            {
                w.WriteNumber("width", c.Width);
                w.WriteNumber("height", c.Height);
            }
            w.WriteEndObject();
        }
        w.WriteEndObject();
    }

    /// <summary>Writes <c>"name": null</c> for no image.</summary>
    public static void Write(Utf8JsonWriter w, string name, ImageRef? image)
    {
        if (image is null) w.WriteNull(name);
        else image.Write(w, name);
    }
}

/// <summary>Turns the text a definition uses for an image (<c>name</c> or <c>sheet#cell</c>) into an <see cref="ImageRef"/>.</summary>
internal static class Images
{
    /// <summary>Why a text names no image, or null when it does. Used for literals the validator can check.</summary>
    public static string? Problem(IReadOnlyDictionary<string, AssetDef> assets, string text)
    {
        var (name, cell) = Split(text);
        if (!assets.TryGetValue(name, out var asset)) return $"There is no asset named '{name}' in 'assets'.";
        if (cell is null) return null;
        if (asset.Sheet is not { } sheet) return $"'{name}' is not a sheet, so '#{cell}' does not name a picture in it. Add a 'sheet' to its entry in 'assets'.";
        return sheet.CellOf(cell) is null ? $"The sheet '{name}' has no cell '{cell}' (it has {sheet.Cells} cells, numbered from 0)." : null;
    }

    /// <summary>The image a text names, or null when it names nothing that exists.</summary>
    public static ImageRef? Resolve(IReadOnlyDictionary<string, AssetDef> assets, string? text)
    {
        if (text is null) return null;
        var (name, cell) = Split(text);
        if (!assets.TryGetValue(name, out var asset)) return null;
        if (cell is null) return new ImageRef(asset.Id);
        if (asset.Sheet is not { } sheet || sheet.CellOf(cell) is not { } n) return null;
        return new ImageRef(asset.Id, new CellRef(n % sheet.Cols, n / sheet.Cols, sheet.Cols, sheet.Rows, sheet.Gap, sheet.Margin, asset.Width, asset.Height));
    }

    private static (string Name, string? Cell) Split(string text)
    {
        var at = text.IndexOf('#');
        return at < 0 ? (text, null) : (text[..at], text[(at + 1)..]);
    }
}
