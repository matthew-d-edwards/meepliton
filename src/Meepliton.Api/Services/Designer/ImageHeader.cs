using System.Buffers.Binary;
using System.Text;

namespace Meepliton.Api.Services;

/// <summary>
/// Reads the pixel size of a PNG, JPEG, GIF or WebP from its header, without decoding the picture, and takes out metadata. Every parser checks
/// its bounds first, so a truncated or hostile file gives null instead of an exception.
/// </summary>
public static class ImageHeader
{
    /// <summary>The width and height in pixels, or null when the header cannot be read.</summary>
    public static (int Width, int Height)? Read(ReadOnlySpan<byte> d) => AssetService.SniffImage(d) switch
    {
        "image/png" => Png(d),
        "image/gif" => Gif(d),
        "image/jpeg" => Jpeg(d),
        "image/webp" => WebP(d),
        _ => null,
    };

    // 8-byte signature, then the IHDR chunk: length(4) "IHDR"(4) width(4) height(4), big-endian.
    private static (int, int)? Png(ReadOnlySpan<byte> d)
    {
        if (d.Length < 24 || !d[12..16].SequenceEqual("IHDR"u8)) return null;
        return Valid(BinaryPrimitives.ReadUInt32BigEndian(d[16..]), BinaryPrimitives.ReadUInt32BigEndian(d[20..]));
    }

    // "GIF89a" then the logical screen: width(2) height(2), little-endian.
    private static (int, int)? Gif(ReadOnlySpan<byte> d) =>
        d.Length < 10 ? null : Valid(BinaryPrimitives.ReadUInt16LittleEndian(d[6..]), BinaryPrimitives.ReadUInt16LittleEndian(d[8..]));

    // Walk the marker segments to the first start-of-frame: length(2) precision(1) height(2) width(2).
    private static (int, int)? Jpeg(ReadOnlySpan<byte> d)
    {
        var i = 2;
        while (i + 4 <= d.Length)
        {
            if (d[i] != 0xFF) return null;
            var marker = d[i + 1];
            if (marker == 0xFF) { i++; continue; }   // fill byte
            if (marker is 0x01 or (>= 0xD0 and <= 0xD8)) { i += 2; continue; }   // markers without a length
            var length = BinaryPrimitives.ReadUInt16BigEndian(d[(i + 2)..]);
            if (length < 2) return null;
            var isFrame = marker is >= 0xC0 and <= 0xCF && marker is not (0xC4 or 0xC8 or 0xCC);
            if (isFrame) return i + 9 > d.Length ? null : Valid(BinaryPrimitives.ReadUInt16BigEndian(d[(i + 7)..]), BinaryPrimitives.ReadUInt16BigEndian(d[(i + 5)..]));
            if (marker == 0xDA) return null;   // start of scan with no frame before it
            i += 2 + length;
        }
        return null;
    }

    // "RIFF" size "WEBP" then the first chunk: lossy (VP8 ), lossless (VP8L) or extended (VP8X).
    private static (int, int)? WebP(ReadOnlySpan<byte> d)
    {
        if (d.Length < 30) return null;
        var kind = d[12..16];
        if (kind.SequenceEqual("VP8 "u8))
        {
            // frame tag(3), start code 9d 01 2a, then width and height in 14 bits each.
            if (d[23] != 0x9D || d[24] != 0x01 || d[25] != 0x2A) return null;
            return Valid(BinaryPrimitives.ReadUInt16LittleEndian(d[26..]) & 0x3FFF, BinaryPrimitives.ReadUInt16LittleEndian(d[28..]) & 0x3FFF);
        }
        if (kind.SequenceEqual("VP8L"u8))
        {
            // signature 0x2F, then width-1 and height-1 in 14 bits each.
            if (d[20] != 0x2F) return null;
            var bits = BinaryPrimitives.ReadUInt32LittleEndian(d[21..]);
            return Valid((bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1);
        }
        if (kind.SequenceEqual("VP8X"u8))
        {
            // flags(4), then canvas width-1 and height-1 in 24 bits each.
            var w = d[24] | (d[25] << 8) | (d[26] << 16);
            var h = d[27] | (d[28] << 8) | (d[29] << 16);
            return Valid(w + 1, h + 1);
        }
        return null;
    }

    private static (int, int)? Valid(long width, long height) =>
        width is >= 1 and <= int.MaxValue && height is >= 1 and <= int.MaxValue ? ((int)width, (int)height) : null;

    /// <summary>True for a PNG or WebP that holds more than one frame; frames have sizes of their own, which nothing here checks.</summary>
    public static bool IsAnimated(ReadOnlySpan<byte> d) => AssetService.SniffImage(d) switch
    {
        "image/png" => Animates(d),
        "image/webp" => d.Length > 20 && d[12..16].SequenceEqual("VP8X"u8) && (d[20] & 0x02) != 0,
        _ => false,
    };

    /// <summary>A PNG moves when the chunk that says so stands before the pixels; names inside other chunks are just bytes.</summary>
    private static bool Animates(ReadOnlySpan<byte> d)
    {
        foreach (var (start, _) in Chunks(d, png: true))
        {
            var name = d.Slice(start + 4, 4);
            if (name.SequenceEqual("acTL"u8)) return true;
            if (name.SequenceEqual("IDAT"u8)) break;
        }
        return false;
    }

    /// <summary>
    /// The picture without what a camera or editor writes about where and how it was made (EXIF, XMP, comments). A JPEG
    /// that needs turning keeps that one fact. What follows the end of the picture (a second image, with metadata of its own)
    /// is cut off.
    /// </summary>
    public static byte[] Clean(byte[] d) => AssetService.SniffImage(d) switch
    {
        "image/jpeg" => CleanJpeg(d),
        "image/png" => CleanPng(d),
        "image/webp" => CleanWebP(d),
        _ => d,
    };

    /// <summary>The chunks of a PNG (length, name, data, checksum) or a WebP (name, length, data, padding), while they fit.</summary>
    private static List<(int Start, int Length)> Chunks(ReadOnlySpan<byte> d, bool png)
    {
        var found = new List<(int, int)>();
        var i = png ? 8 : 12;
        while (i + 8 <= d.Length)
        {
            var size = png ? BinaryPrimitives.ReadUInt32BigEndian(d[i..]) : BinaryPrimitives.ReadUInt32LittleEndian(d[(i + 4)..]);
            var whole = png ? size + 12L : 8L + size + (size & 1);
            if (whole > d.Length - i) break;
            found.Add((i, (int)whole));
            i += (int)whole;
        }
        return found;
    }

    private static byte[] CleanPng(byte[] d)
    {
        var kept = new MemoryStream();
        kept.Write(d, 0, 8);
        foreach (var (start, length) in Chunks(d, png: true))
        {
            var name = Encoding.ASCII.GetString(d, start + 4, 4);
            if (name is not ("eXIf" or "tEXt" or "zTXt" or "iTXt" or "tIME")) kept.Write(d, start, length);
            if (name == "IEND") break;
        }
        return kept.ToArray();
    }

    private static byte[] CleanWebP(byte[] d)
    {
        // Nothing past the length the file gives for itself belongs to it.
        var said = d.Length >= 8 ? BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(4)) : 0;
        if (said >= 4 && said + 8L < d.Length) d = d[..(int)(said + 8)];
        var kept = new MemoryStream();
        kept.Write(d, 0, 12);
        var end = 12;
        foreach (var (start, length) in Chunks(d, png: false))
        {
            end = start + length;
            var name = Encoding.ASCII.GetString(d, start, 4);
            if (name is "EXIF" or "XMP ") continue;
            var at = (int)kept.Length;
            kept.Write(d, start, length);
            if (name == "VP8X" && length > 8) kept.GetBuffer()[at + 8] &= unchecked((byte)~0x0C);
        }
        kept.Write(d, end, d.Length - end);
        var result = kept.ToArray();
        if (result.Length != d.Length) BinaryPrimitives.WriteUInt32LittleEndian(result.AsSpan(4), (uint)(result.Length - 8));
        return result;
    }

    /// <summary>Marker by marker, through every scan, to the first end of image.</summary>
    private static byte[] CleanJpeg(byte[] d)
    {
        var kept = new MemoryStream();
        kept.Write(d, 0, 2);
        var i = 2;
        while (i + 1 < d.Length)
        {
            var marker = d[i + 1];
            // Fill and stray bytes between segments are dropped, as a decoder passes over them.
            if (d[i] != 0xFF || marker is 0xFF or 0x00) { i++; continue; }
            // The end, or the start of another picture.
            if (marker is 0xD9 or 0xD8) { kept.Write([0xFF, 0xD9]); break; }
            if (marker is 0x01 or (>= 0xD0 and <= 0xD7)) { kept.Write(d, i, 2); i += 2; continue; }
            if (i + 4 > d.Length) break;
            var length = BinaryPrimitives.ReadUInt16BigEndian(d.AsSpan(i + 2));
            if (length < 2 || i + 2 + length > d.Length) break;
            if (marker == 0xE1 && Orientation(d.AsSpan(i + 4, length - 2)) is > 1 and <= 8 and var turn)
                kept.Write([0xFF, 0xE1, 0, 34, .. "Exif\0\0MM\0*"u8, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte)turn, 0, 0, 0, 0, 0, 0]);
            // APP1 is EXIF and XMP, APP13 is IPTC, FE a comment.
            else if (marker is not (0xE1 or 0xED or 0xFE)) kept.Write(d, i, length + 2);
            i += 2 + length;
            if (marker != 0xDA) continue;
            // The scan's own bytes run to the next marker: FF followed by anything but a stuffed zero, a restart or more FF.
            var end = i;
            while (end < d.Length && !(d[end] == 0xFF && end + 1 < d.Length && d[end + 1] is not (0x00 or 0xFF or (>= 0xD0 and <= 0xD7)))) end++;
            kept.Write(d, i, end - i);
            i = end;
        }
        return kept.ToArray();
    }

    /// <summary>The orientation tag of an EXIF block, or 1.</summary>
    private static int Orientation(ReadOnlySpan<byte> exif)
    {
        if (exif.Length < 14 || !exif[..6].SequenceEqual("Exif\0\0"u8)) return 1;
        var t = exif[6..];
        var big = t[0] == (byte)'M';
        ushort Short(ReadOnlySpan<byte> x) => big ? BinaryPrimitives.ReadUInt16BigEndian(x) : BinaryPrimitives.ReadUInt16LittleEndian(x);
        var first = big ? BinaryPrimitives.ReadUInt32BigEndian(t[4..]) : BinaryPrimitives.ReadUInt32LittleEndian(t[4..]);
        if (first > t.Length - 2) return 1;
        var at = (int)first;
        for (var n = Short(t[at..]); n > 0 && at + 14 <= t.Length; n--, at += 12)
            if (Short(t[(at + 2)..]) == 0x0112) return Short(t[(at + 10)..]);
        return 1;
    }
}
