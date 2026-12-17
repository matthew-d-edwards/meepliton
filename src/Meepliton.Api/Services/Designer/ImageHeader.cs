using System.Buffers.Binary;

namespace Meepliton.Api.Services;

/// <summary>
/// Reads the pixel size of a PNG, JPEG, GIF or WebP from its header, without decoding the picture. Every parser checks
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
}
