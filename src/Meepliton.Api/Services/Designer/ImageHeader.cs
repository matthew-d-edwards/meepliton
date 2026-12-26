using System.Buffers.Binary;

namespace Meepliton.Api.Services;

/// <summary>
/// Reads the pixel size of a PNG, JPEG, GIF or WebP from its header, without decoding the picture, and rebuilds a picture from
/// the parts allowed in one. Every parser checks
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

    /// <summary>
    /// The largest width and the largest height any part of the picture states: a WebP's canvas and the image on it are two
    /// sizes, and a decoder makes room for each. Null when one of them cannot be read. A stored picture is held to the pixel
    /// limit by this, not by the one size its header shows first.
    /// </summary>
    public static (int Width, int Height)? Largest(ReadOnlySpan<byte> d)
    {
        if (Read(d) is not var (width, height)) return null;
        if (AssetService.SniffImage(d) != "image/webp" || !d[12..16].SequenceEqual("VP8X"u8)) return (width, height);
        // Extended: the canvas was read above; the image itself is a chunk further on, with a header of its own.
        var end = (int)Math.Min(BinaryPrimitives.ReadUInt32LittleEndian(d[4..]) + 8L, d.Length);
        var images = 0;
        for (var i = 12; i + 8 <= end;)
        {
            var size = BinaryPrimitives.ReadUInt32LittleEndian(d[(i + 4)..]);
            if (size > end - i - 8) return null;
            if (Is(d.Slice(i, 4), "VP8 ", "VP8L"))
            {
                // Read as the file it would be on its own: twelve bytes of header, then this chunk.
                if (size < 10) return null;
                Span<byte> alone = stackalloc byte[30];
                d[..12].CopyTo(alone);
                d.Slice(i, 18).CopyTo(alone[12..]);
                if (WebP(alone) is not var (w, h)) return null;
                (width, height) = (Math.Max(width, w), Math.Max(height, h));
                images++;
            }
            i += 8 + (int)size + (int)(size & 1);
        }
        return images == 1 ? (width, height) : null;
    }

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
            if (IsFrame(marker)) return i + 9 > d.Length ? null : Valid(BinaryPrimitives.ReadUInt16BigEndian(d[(i + 7)..]), BinaryPrimitives.ReadUInt16BigEndian(d[(i + 5)..]));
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
        foreach (var (start, _) in Chunks(d))
        {
            var name = d.Slice(start + 4, 4);
            if (name.SequenceEqual("acTL"u8)) return true;
            if (name.SequenceEqual("IDAT"u8)) break;
        }
        return false;
    }

    /// <summary>
    /// The picture rebuilt from the parts a still picture is made of and nothing else (format reference, 19.5), or null when
    /// the file is not built as its type says: a part that runs past the end, no header first, no pixels. Whatever is not
    /// on the list is left out, so what a camera, an editor or a signing tool adds (EXIF, XMP, comments, thumbnails, colour
    /// profiles, C2PA) is gone without being known by name. A JPEG that needs turning keeps that one fact. What follows the
    /// end of the picture is cut off.
    /// </summary>
    public static byte[]? Clean(byte[] d) => AssetService.SniffImage(d) switch
    {
        "image/jpeg" => CleanJpeg(d),
        "image/png" => CleanPng(d),
        "image/webp" => CleanWebP(d),
        _ => null,
    };

    /// <summary>The chunks of a PNG (length, name, data, checksum), while they fit.</summary>
    private static List<(int Start, int Length)> Chunks(ReadOnlySpan<byte> d)
    {
        var found = new List<(int, int)>();
        var i = 8;
        while (i + 12 <= d.Length)
        {
            var whole = BinaryPrimitives.ReadUInt32BigEndian(d[i..]) + 12L;
            if (whole > d.Length - i) break;
            found.Add((i, (int)whole));
            i += (int)whole;
        }
        return found;
    }

    private static bool Is(ReadOnlySpan<byte> name, params string[] names)
    {
        foreach (var n in names)
            if (name.Length == n.Length && name[0] == n[0] && name[1] == n[1] && name[2] == n[2] && name[3] == n[3]) return true;
        return false;
    }

    /// <summary>Header (first, 13 bytes), palette, transparency, the three colour-space numbers, pixels, end.</summary>
    private static byte[]? CleanPng(byte[] d)
    {
        var kept = new MemoryStream();
        kept.Write(d, 0, 8);
        var pixels = false;
        var chunks = Chunks(d);
        for (var n = 0; n < chunks.Count; n++)
        {
            var (start, length) = chunks[n];
            var name = d.AsSpan(start + 4, 4);
            var header = Is(name, "IHDR");
            if (n == 0 && !(header && length == 25)) return null;
            if (n == 0 || (!header && Is(name, "PLTE", "tRNS", "gAMA", "sRGB", "cHRM", "IDAT", "IEND"))) kept.Write(d, start, length);
            pixels |= Is(name, "IDAT");
            if (Is(name, "IEND")) return pixels ? kept.ToArray() : null;
        }
        return null;   // a chunk that does not fit, or no end
    }

    /// <summary>The header (when extended), the transparency and the one image; the flags say only what is left.</summary>
    private static byte[]? CleanWebP(byte[] d)
    {
        if (d.Length < 12) return null;
        // Nothing past the length the file gives for itself belongs to it.
        var end = (int)Math.Min(BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(4)) + 8L, d.Length);
        var kept = new MemoryStream();
        kept.Write(d, 0, 12);
        var pixels = false;
        for (var i = 12; i + 8 <= end;)
        {
            var size = BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(i + 4));
            if (size > end - i - 8) return null;
            var name = d.AsSpan(i, 4);
            var image = Is(name, "VP8 ", "VP8L");
            var extended = i == 12 && Is(name, "VP8X") && size == 10;
            if (i == 12 && !image && !extended) return null;
            if (extended || Is(name, "ALPH") || (image && !pixels))
            {
                var at = (int)kept.Length;
                kept.Write(d, i, 8 + (int)size);
                if ((size & 1) == 1) kept.WriteByte(0);   // the last chunk of a file may come without its padding byte
                if (extended) BinaryPrimitives.WriteUInt32LittleEndian(kept.GetBuffer().AsSpan(at + 8), d[i + 8] & 0x10u);   // transparency, the one flag left true
            }
            pixels |= image;
            i += 8 + (int)size + (int)(size & 1);
        }
        if (!pixels) return null;
        var result = kept.ToArray();
        BinaryPrimitives.WriteUInt32LittleEndian(result.AsSpan(4), (uint)(result.Length - 8));
        return result;
    }

    private static bool IsFrame(byte marker) => marker is >= 0xC0 and <= 0xCF && marker is not (0xC4 or 0xC8 or 0xCC);

    /// <summary>The most scans a JPEG may have: a progressive picture is built up in about ten. Each scan is a pass over every pixel for whoever decodes it.</summary>
    public const int MaxJpegScans = 32;

    /// <summary>The most parts (tables, frame, scans and the rest) a JPEG may have before its end.</summary>
    public const int MaxJpegParts = 512;

    /// <summary>
    /// Marker by marker, through every scan, to the first end of image. Kept: a JFIF header without its thumbnail, Adobe's
    /// colour transform, the tables, the frame, the restart interval and the scans. One frame and no more: a second would
    /// have a size of its own. More scans or parts than a picture is made of is refused.
    /// </summary>
    private static byte[]? CleanJpeg(byte[] d)
    {
        var kept = new MemoryStream();
        kept.Write(d, 0, 2);
        bool frame = false, scan = false;
        int scans = 0, parts = 0;
        var i = 2;
        while (i + 1 < d.Length)
        {
            var marker = d[i + 1];
            // Fill and stray bytes between segments are dropped, as a decoder passes over them.
            if (d[i] != 0xFF || marker is 0xFF or 0x00) { i++; continue; }
            // The end, or the start of another picture.
            if (marker is 0xD9 or 0xD8) break;
            if (marker is 0x01 or (>= 0xD0 and <= 0xD7)) { i += 2; continue; }   // outside a scan these say nothing
            if (i + 4 > d.Length) return null;
            var length = BinaryPrimitives.ReadUInt16BigEndian(d.AsSpan(i + 2));
            if (length < 2 || i + 2 + length > d.Length) return null;
            var body = d.AsSpan(i + 4, length - 2);
            if (++parts > MaxJpegParts || (IsFrame(marker) && frame) || (marker == 0xDA && ++scans > MaxJpegScans)) return null;
            if (marker == 0xE1)
            {
                if (Orientation(body) is > 1 and <= 8 and var turn)
                    kept.Write([0xFF, 0xE1, 0, 34, .. "Exif\0\0MM\0*"u8, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte)turn, 0, 0, 0, 0, 0, 0]);
            }
            else if (marker == 0xE0)
            {
                // JFIF: version and density, written again with a thumbnail of no size. JFXX (a thumbnail) is not kept.
                if (body.Length >= 14 && body[..5].SequenceEqual("JFIF\0"u8)) kept.Write([0xFF, 0xE0, 0, 16, .. body[..12], 0, 0]);
            }
            else if (marker == 0xEE ? body.Length == 12 && body[..5].SequenceEqual("Adobe"u8)
                     : IsFrame(marker) || marker is 0xC4 or 0xCC or 0xDB or 0xDD or 0xDA)
                kept.Write(d, i, length + 2);
            frame |= IsFrame(marker);
            i += 2 + length;
            if (marker != 0xDA) continue;
            if (!frame) return null;   // a scan with no frame before it
            scan = true;
            // The scan's own bytes run to the next marker: FF followed by anything but a stuffed zero, a restart or more FF.
            var end = i;
            while (end < d.Length && !(d[end] == 0xFF && end + 1 < d.Length && d[end + 1] is not (0x00 or 0xFF or (>= 0xD0 and <= 0xD7)))) end++;
            kept.Write(d, i, end - i);
            i = end;
        }
        if (!scan) return null;
        kept.Write([0xFF, 0xD9]);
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
