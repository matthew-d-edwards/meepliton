using System.Buffers.Binary;
using System.Text;

namespace Meepliton.Tests.Integration;

/// <summary>Tiny hand-built image headers for upload tests: only the part of each file the server reads, padded to a length.</summary>
internal static class TestImages
{
    public static byte[] Png(int size = 64, int width = 8, int height = 8)
    {
        var data = new byte[Math.Max(size, 33)];
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }.CopyTo(data, 0);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(8), 13);
        "IHDR"u8.CopyTo(data.AsSpan(12));
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(16), (uint)width);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(20), (uint)height);
        // The padding is a chunk of its own: bytes outside any chunk are not kept.
        if (size >= 45)
        {
            BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(33), (uint)(size - 45));
            "paDd"u8.CopyTo(data.AsSpan(37));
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

    /// <summary>A JPEG with an APP0 segment first, then the start-of-frame segment the size comes from.</summary>
    public static byte[] Jpeg(int width = 640, int height = 480)
    {
        var data = new List<byte> { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x06, 0, 0, 0, 0 };
        data.AddRange([0xFF, 0xC2, 0x00, 0x11, 8, (byte)(height >> 8), (byte)height, (byte)(width >> 8), (byte)width, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
        return [.. data];
    }

    public static byte[] WebpLossy(int width = 100, int height = 50)
    {
        var data = new byte[40];
        Encoding.ASCII.GetBytes("RIFF").CopyTo(data, 0);
        Encoding.ASCII.GetBytes("WEBPVP8 ").CopyTo(data, 8);
        new byte[] { 0x9D, 0x01, 0x2A }.CopyTo(data, 23);
        BinaryPrimitives.WriteUInt16LittleEndian(data.AsSpan(26), (ushort)width);
        BinaryPrimitives.WriteUInt16LittleEndian(data.AsSpan(28), (ushort)height);
        return data;
    }

    public static byte[] WebpLossless(int width = 100, int height = 50)
    {
        var data = new byte[40];
        Encoding.ASCII.GetBytes("RIFF").CopyTo(data, 0);
        Encoding.ASCII.GetBytes("WEBPVP8L").CopyTo(data, 8);
        data[20] = 0x2F;
        BinaryPrimitives.WriteUInt32LittleEndian(data.AsSpan(21), (uint)(width - 1) | ((uint)(height - 1) << 14));
        return data;
    }

    public static byte[] WebpExtended(int width = 100, int height = 50)
    {
        var data = new byte[40];
        Encoding.ASCII.GetBytes("RIFF").CopyTo(data, 0);
        Encoding.ASCII.GetBytes("WEBPVP8X").CopyTo(data, 8);
        data[24] = (byte)(width - 1); data[25] = (byte)((width - 1) >> 8); data[26] = (byte)((width - 1) >> 16);
        data[27] = (byte)(height - 1); data[28] = (byte)((height - 1) >> 8); data[29] = (byte)((height - 1) >> 16);
        return data;
    }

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
