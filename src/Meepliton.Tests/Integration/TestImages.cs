using System.Buffers.Binary;
using System.Text;

namespace Meepliton.Tests.Integration;

/// <summary>Tiny hand-built image headers for upload tests: only the part of each file the server reads, padded to a length.</summary>
internal static class TestImages
{
    /// <summary>A whole PNG of exactly <paramref name="size"/> bytes (header, pixels, end); below 57 bytes, only the start of one.</summary>
    public static byte[] Png(int size = 64, int width = 8, int height = 8)
    {
        var data = new byte[Math.Max(size, 33)];
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }.CopyTo(data, 0);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(8), 13);
        "IHDR"u8.CopyTo(data.AsSpan(12));
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(16), (uint)width);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(20), (uint)height);
        if (size >= 57)
        {
            BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(33), (uint)(size - 57));
            "IDAT"u8.CopyTo(data.AsSpan(37));
            "IEND"u8.CopyTo(data.AsSpan(size - 8));
        }
        return size >= 33 ? data : data[..size];
    }

    public static byte[] Gif(int width = 5, int height = 3)
    {
        var data = new byte[16];
        Encoding.ASCII.GetBytes("GIF89a").CopyTo(data, 0);
        BinaryPrimitives.WriteUInt16LittleEndian(data.AsSpan(6), (ushort)width);
        BinaryPrimitives.WriteUInt16LittleEndian(data.AsSpan(8), (ushort)height);
        return data;
    }

    /// <summary>A JPEG: a JFIF header, the start-of-frame segment the size comes from, and (unless left out) one scan and the end.</summary>
    public static byte[] Jpeg(int width = 640, int height = 480, bool scan = true)
    {
        var data = new List<byte> { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, (byte)'J', (byte)'F', (byte)'I', (byte)'F', 0, 1, 1, 0, 0, 1, 0, 1, 0, 0 };
        data.AddRange([0xFF, 0xC2, 0x00, 0x11, 8, (byte)(height >> 8), (byte)height, (byte)(width >> 8), (byte)width, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
        if (scan) data.AddRange([0xFF, 0xDA, 0, 2, (byte)'p', (byte)'x', 0xFF, 0xD9]);
        return [.. data];
    }

    /// <summary>A WebP file of the chunks given, each padded to an even length, with the length the file gives for itself set.</summary>
    public static byte[] WebpOf(params (string Name, byte[] Data)[] chunks)
    {
        var data = new List<byte>([.. "RIFF"u8, 0, 0, 0, 0, .. "WEBP"u8]);
        foreach (var (name, content) in chunks)
        {
            var length = new byte[4];
            BinaryPrimitives.WriteUInt32LittleEndian(length, (uint)content.Length);
            data.AddRange([.. Encoding.ASCII.GetBytes(name), .. length, .. content]);
            if (content.Length % 2 == 1) data.Add(0);
        }
        var all = data.ToArray();
        BinaryPrimitives.WriteUInt32LittleEndian(all.AsSpan(4), (uint)(all.Length - 8));
        return all;
    }

    public static byte[] WebpLossy(int width = 100, int height = 50)
    {
        var bits = new byte[20];
        new byte[] { 0x9D, 0x01, 0x2A }.CopyTo(bits, 3);
        BinaryPrimitives.WriteUInt16LittleEndian(bits.AsSpan(6), (ushort)width);
        BinaryPrimitives.WriteUInt16LittleEndian(bits.AsSpan(8), (ushort)height);
        return WebpOf(("VP8 ", bits));
    }

    public static byte[] LosslessBits(int width, int height)
    {
        var bits = new byte[20];
        bits[0] = 0x2F;
        BinaryPrimitives.WriteUInt32LittleEndian(bits.AsSpan(1), (uint)(width - 1) | ((uint)(height - 1) << 14));
        return bits;
    }

    public static byte[] WebpLossless(int width = 100, int height = 50) => WebpOf(("VP8L", LosslessBits(width, height)));

    /// <summary>The 10 bytes of an extended header: flags, then the canvas.</summary>
    public static byte[] ExtendedHeader(int width, int height, byte flags = 0) =>
    [
        flags, 0, 0, 0,
        (byte)(width - 1), (byte)((width - 1) >> 8), (byte)((width - 1) >> 16),
        (byte)(height - 1), (byte)((height - 1) >> 8), (byte)((height - 1) >> 16),
    ];

    public static byte[] WebpExtended(int width = 100, int height = 50) =>
        WebpOf(("VP8X", ExtendedHeader(width, height)), ("VP8L", LosslessBits(width, height)));

    /// <summary>A PNG of real chunks (checksums left at zero): the header, then each chunk named.</summary>
    public static byte[] PngOf(params (string Name, string Data)[] chunks)
    {
        var data = new List<byte>(Png(33));
        foreach (var (name, content) in chunks)
        {
            var bytes = Encoding.ASCII.GetBytes(content);
            var length = new byte[4];
            BinaryPrimitives.WriteUInt32BigEndian(length, (uint)bytes.Length);
            data.AddRange([.. length, .. Encoding.ASCII.GetBytes(name), .. bytes, 0, 0, 0, 0]);
        }
        return [.. data];
    }
}
