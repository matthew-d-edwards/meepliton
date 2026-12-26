using System.Text;
using FluentAssertions;
using Meepliton.Api.Services;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>What a camera writes beside a picture (where it was taken) is not stored; a still picture only.</summary>
public class PictureMetadataTests
{
    private static string Text(byte[] data) => Encoding.Latin1.GetString(data);

    /// <summary>A JPEG with an EXIF block holding an orientation and, standing in for a position, some words.</summary>
    private static byte[] Photo(byte orientation)
    {
        byte[] exif = [.. "Exif\0\0MM\0*"u8, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0, .. "GPS-HERE"u8];
        byte[] plain = TestImages.Jpeg(32, 16);
        return [.. plain[..2], 0xFF, 0xE1, 0, (byte)(exif.Length + 2), .. exif, .. plain[2..]];
    }

    private static byte[] Segment(byte marker, params byte[] body) => [0xFF, marker, (byte)((body.Length + 2) >> 8), (byte)(body.Length + 2), .. body];
    private static byte[] Words(string text) => Encoding.Latin1.GetBytes(text);

    [Theory]
    [InlineData(1)]
    [InlineData(6)]
    public void A_photo_loses_where_it_was_taken_and_stays_the_right_way_up(byte orientation)
    {
        var clean = ImageHeader.Clean(Photo(orientation))!;
        Text(clean).Should().NotContain("GPS-HERE");
        ImageHeader.Read(clean).Should().Be((32, 16));
        Text(clean).Contains("Exif").Should().Be(orientation != 1);
        ImageHeader.Clean(clean).Should().Equal(clean);
    }

    [Fact]
    public void A_jpeg_keeps_only_the_parts_a_picture_is_made_of()
    {
        byte[] start = [0xFF, 0xD8];
        byte[] thumbnailed = Segment(0xE0, [.. "JFIF\0"u8, 1, 2, 1, 0, 72, 0, 72, 1, 1, .. Words("THM")]);       // a JFIF header carrying a 1 x 1 thumbnail
        byte[] adobe = Segment(0xEE, [.. "Adobe"u8, 0, 100, 0, 0, 0, 0, 1]);
        byte[] tables = [.. Segment(0xDB, 1, 2, 3), .. Segment(0xC4, 4, 5), .. Segment(0xDD, 0, 8)];
        byte[] frame = TestImages.Jpeg(32, 16, scan: false)[20..];
        byte[] scan = [.. Segment(0xDA, 1, 2), (byte)'p', (byte)'x', 0xFF, 0xD0, (byte)'q', 0xFF, 0xD9];
        byte[][] unwanted =
        [
            Segment(0xE0, [.. "JFXX\0"u8, 0x13, 1, 1, .. Words("SECRET-thumbnail")]),                         // a thumbnail of the uncropped picture
            Segment(0xEB, [.. "JP\0\0"u8, .. Words("jumbc2pa SECRET-signer")]),                               // C2PA: who made it, with what
            Segment(0xE2, [.. "ICC_PROFILE\0"u8, 1, 1, .. Words("SECRET-monitor")]),                          // a colour profile names a device
            Segment(0xED, Words("Photoshop 3.0 SECRET-iptc")), Segment(0xFE, Words("SECRET-comment")),
            Segment(0xE5, Words("SECRET-unknown")), Segment(0xEE, Words("Adobe SECRET-not-the-transform")),
            Segment(0xE0, Words("SECRET-not-jfif")), Segment(0xDC, 0, 16),
        ];

        var clean = ImageHeader.Clean([.. start, .. thumbnailed, .. unwanted.SelectMany(x => x), .. adobe, .. tables, .. frame, .. unwanted[1], .. scan, .. Words("SECRET-after")])!;

        byte[] header = Segment(0xE0, [.. "JFIF\0"u8, 1, 2, 1, 0, 72, 0, 72, 0, 0]);
        clean.Should().Equal([.. start, .. header, .. adobe, .. tables, .. frame, .. scan]);
        Text(clean).Should().NotContain("SECRET").And.NotContain("THM");
        ImageHeader.Read(clean).Should().Be((32, 16));
    }

    [Fact]
    public void A_jpeg_that_is_not_built_as_one_is_refused()
    {
        var whole = TestImages.Jpeg(32, 16);
        ImageHeader.Clean(whole).Should().NotBeNull();
        ImageHeader.Clean(TestImages.Jpeg(32, 16, scan: false)).Should().BeNull("there are no pixels");
        ImageHeader.Clean([0xFF, 0xD8, .. Segment(0xDA, 1, 2), (byte)'p', 0xFF, 0xD9]).Should().BeNull("a scan needs a frame before it");
        ImageHeader.Clean([0xFF, 0xD8, 0xFF, 0xE1, 0xFF, 0xFF, .. whole[2..]]).Should().BeNull("the first segment says it is longer than the file");
        ImageHeader.Clean([0xFF, 0xD8, 0xFF, 0xDB, 0, 1, .. whole[2..]]).Should().BeNull("a segment cannot be shorter than its own length");
        // Cut off in the middle of the pixels: what there is is kept, and the end is written.
        ImageHeader.Clean(whole[..^3]).Should().Equal([.. whole[..^3], 0xFF, 0xD9]);
    }

    [Fact]
    public void A_png_keeps_only_the_parts_a_picture_is_made_of_and_an_animated_one_is_known()
    {
        var clean = ImageHeader.Clean(TestImages.PngOf(
            ("tEXt", "SECRET-note"), ("caBX", "jumbc2pa SECRET-signer"), ("iCCP", "SECRET-monitor"), ("gAMA", "gama"), ("sRGB", "s"), ("cHRM", "chrm"),
            ("PLTE", "palette"), ("tRNS", "clear"), ("pHYs", "SECRET-size"), ("prVt", "SECRET-private"), ("IHDR", "SECRET-second-header"),
            ("IDAT", "pixels"), ("eXIf", "SECRET-gps"), ("IDAT", "more"), ("tIME", "SECRET-when"), ("IEND", "")))!;
        clean.Should().Equal(TestImages.PngOf(("gAMA", "gama"), ("sRGB", "s"), ("cHRM", "chrm"), ("PLTE", "palette"), ("tRNS", "clear"), ("IDAT", "pixels"), ("IDAT", "more"), ("IEND", "")));
        ImageHeader.IsAnimated(clean).Should().BeFalse();
        ImageHeader.IsAnimated(TestImages.PngOf(("acTL", "12345678"), ("IDAT", "pixels"))).Should().BeTrue();
    }

    [Fact]
    public void A_png_with_a_bad_first_chunk_or_no_pixels_or_no_end_is_refused()
    {
        byte[] signature = TestImages.Png(33)[..8];
        ImageHeader.Clean(TestImages.PngOf(("IDAT", "pixels"), ("IEND", ""))).Should().NotBeNull();
        ImageHeader.Clean([.. signature, 0, 0, 0, 5, .. "IHDR"u8, 1, 2, 3, 4, 5, 0, 0, 0, 0, .. TestImages.PngOf(("IDAT", "pixels"), ("IEND", ""))[33..]])
            .Should().BeNull("the header is 13 bytes, never 5");
        ImageHeader.Clean([.. signature, 0xFF, 0xFF, 0xFF, 0xFF, .. TestImages.Png(64)[12..]]).Should().BeNull("the first chunk says it is longer than the file");
        ImageHeader.Clean([.. signature, 0, 0, 0, 13, .. "tEXt"u8, .. TestImages.Png(64)[16..]]).Should().BeNull("the header comes first");
        ImageHeader.Clean(TestImages.PngOf(("IEND", ""))).Should().BeNull("there are no pixels");
        ImageHeader.Clean(TestImages.PngOf(("IDAT", "pixels"))).Should().BeNull("there is no end");
        ImageHeader.Clean([.. TestImages.PngOf(("IDAT", "pixels")), 0, 0, 0, 99, .. "IEND"u8, 0, 0, 0, 0]).Should().BeNull("a later chunk runs past the end");
        ImageHeader.Clean(TestImages.Gif()).Should().BeNull("only the three kinds are rebuilt");
    }

    [Fact]
    public void A_webp_keeps_its_header_transparency_and_one_image_and_its_flags_say_only_that()
    {
        var header = TestImages.ExtendedHeader(40, 30, flags: 0x3E);   // colour profile, transparency, EXIF, XMP, animation
        var bits = TestImages.LosslessBits(40, 30);
        var clean = ImageHeader.Clean(TestImages.WebpOf(
            ("VP8X", header), ("ICCP", Words("SECRET-monitor")), ("ALPH", Words("clear")), ("VP8L", bits), ("EXIF", Words("SECRET-gps")),
            ("XMP ", Words("SECRET-xmp")), ("C2PA", Words("SECRET-signer")), ("VP8L", Words("SECRET-second-image")), ("VP8X", header)))!;
        clean.Should().Equal(TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(40, 30, flags: 0x10)), ("ALPH", Words("clear")), ("VP8L", bits)));
        ImageHeader.Read(clean).Should().Be((40, 30));
        ImageHeader.IsAnimated(clean).Should().BeFalse();
    }

    [Fact]
    public void A_webp_whose_last_chunk_comes_without_its_padding_is_read_and_one_whose_chunk_does_not_fit_is_refused()
    {
        var bits = TestImages.LosslessBits(40, 30)[..19];                     // an odd length
        var padded = TestImages.WebpOf(("VP8L", bits));
        var unpadded = padded[..^1];
        ImageHeader.Clean(unpadded).Should().Equal(padded);                   // whatever length it gives for itself
        unpadded[4]--;
        ImageHeader.Clean(unpadded).Should().Equal(padded);

        var whole = TestImages.WebpLossy();
        ImageHeader.Clean(whole).Should().Equal(whole);
        ImageHeader.Clean(whole[..^2]).Should().BeNull("the image chunk says it is longer than the file");
        ImageHeader.Clean(TestImages.WebpOf(("EXIF", Words("SECRET")), ("VP8L", bits))).Should().BeNull("the image or the extended header comes first");
        ImageHeader.Clean(TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(4, 4)), ("EXIF", Words("SECRET")))).Should().BeNull("there are no pixels");
        ImageHeader.Clean(TestImages.WebpOf(("VP8X", [1, 2, 3, 4]), ("VP8L", bits))).Should().BeNull("an extended header is 10 bytes");
        ImageHeader.Clean([.. whole[..12], .. "VP8 "u8, 0xFF, 0xFF, 0xFF, 0x7F, .. whole[20..]]).Should().BeNull();
        // Bytes after the last whole chunk, too few to be one, are not kept.
        byte[] tail = [.. whole, .. Words("SECRET")];
        tail[4] += 6;
        ImageHeader.Clean(tail).Should().Equal(whole);
    }

    [Fact]
    public void A_second_image_behind_the_first_is_cut_off_and_every_scan_of_the_first_is_kept()
    {
        // Two scans (as a progressive picture has), with a stuffed FF and a restart inside, then the end and a whole second photo.
        byte[] scans = [0xFF, 0xDA, 0, 2, (byte)'o', (byte)'n', (byte)'e', 0xFF, 0x00, 0xFF, 0xD0, 0xFF, 0xDA, 0, 2, (byte)'t', (byte)'w', (byte)'o', 0xFF, 0xD9];
        byte[] whole = [.. TestImages.Jpeg(32, 16, scan: false), .. scans];
        ImageHeader.Clean([.. whole, .. Photo(6), .. "trailer"u8]).Should().Equal(whole);
    }

    [Fact]
    public void A_stray_byte_before_the_metadata_does_not_keep_it()
    {
        var photo = Photo(1);
        Text(ImageHeader.Clean([.. photo[..2], 0xFF, 0x01, 0x00, .. photo[2..]])!).Should().NotContain("GPS-HERE");
    }

    [Fact]
    public void A_png_ends_at_its_end_and_a_webp_at_the_length_it_gives()
    {
        var png = TestImages.PngOf(("IDAT", "pixels"), ("IEND", ""));
        ImageHeader.Clean([.. png, .. TestImages.PngOf(("tEXt", "GPS-HERE"))]).Should().Equal(png);
        ImageHeader.Clean([.. png, .. "GPS"u8]).Should().Equal(png);
        var webp = TestImages.WebpLossy();
        ImageHeader.Clean([.. webp, .. "GPS-HERE"u8]).Should().Equal(webp);
    }

    [Fact]
    public void The_word_for_pixels_inside_a_note_does_not_hide_that_a_png_moves() =>
        ImageHeader.IsAnimated(TestImages.PngOf(("tEXt", "IDAT"), ("acTL", "12345678"), ("IDAT", "pixels"))).Should().BeTrue();

    // ---- every size a file states, and how much work it asks of whoever shows it ----

    [Fact]
    public void A_webp_whose_image_is_larger_than_the_canvas_it_states_is_measured_by_the_larger()
    {
        // A 10 x 10 canvas over an image of 16384 x 16384: a browser makes room for the image.
        var hidden = TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(10, 10)), ("VP8L", TestImages.LosslessBits(16384, 16384)));
        var clean = ImageHeader.Clean(hidden)!;
        ImageHeader.Read(clean).Should().Be((10, 10));
        ImageHeader.Largest(clean).Should().Be((16384, 16384));

        var lossy = TestImages.WebpLossy(9000, 20)[12..];
        byte[] wide = [.. "RIFF"u8, 0, 0, 0, 0, .. "WEBP"u8, .. "VP8X"u8, 10, 0, 0, 0, .. TestImages.ExtendedHeader(10, 10), .. lossy];
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(wide.AsSpan(4), (uint)(wide.Length - 8));
        ImageHeader.Largest(ImageHeader.Clean(wide)!).Should().Be((9000, 20));

        // An honest one is its own size, and a canvas with an image that cannot be read has no size at all.
        ImageHeader.Largest(TestImages.WebpExtended(100, 50)).Should().Be((100, 50));
        ImageHeader.Largest(TestImages.WebpLossy(100, 50)).Should().Be((100, 50));
        ImageHeader.Largest(TestImages.Png()).Should().Be(ImageHeader.Read(TestImages.Png()));
        ImageHeader.Largest(TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(10, 10)), ("VP8L", new byte[20]))).Should().BeNull();
        ImageHeader.Largest(TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(10, 10)), ("VP8L", [0x2F, 0, 0]))).Should().BeNull();
        ImageHeader.Largest(TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(10, 10)))).Should().BeNull();
    }

    private static byte[] Frame(ushort size) => [0xFF, 0xC2, 0, 11, 8, (byte)(size >> 8), (byte)size, (byte)(size >> 8), (byte)size, 1, 1, 0x11, 0];
    private static readonly byte[] Scan = [0xFF, 0xDA, 0, 8, 1, 1, 0, 0, 0, 0, (byte)'p', (byte)'x'];

    [Fact]
    public void A_jpeg_with_a_second_frame_is_refused()
    {
        byte[] two = [0xFF, 0xD8, .. Frame(8), .. Frame(65000), .. Scan, 0xFF, 0xD9];
        ImageHeader.Clean(two).Should().BeNull();
        byte[] between = [0xFF, 0xD8, .. Frame(8), .. Scan, .. Frame(65000), .. Scan, 0xFF, 0xD9];
        ImageHeader.Clean(between).Should().BeNull();
        byte[] one = [0xFF, 0xD8, .. Frame(8), .. Scan, 0xFF, 0xD9];
        ImageHeader.Read(ImageHeader.Clean(one)!).Should().Be((8, 8));
    }

    [Fact]
    public void A_jpeg_of_more_scans_or_parts_than_a_picture_has_is_refused()
    {
        byte[] Of(int scans, int tables = 0) =>
            [0xFF, 0xD8, .. Enumerable.Repeat(Segment(0xDB, 1, 2, 3), tables).SelectMany(x => x), .. Frame(4096), .. Enumerable.Repeat(Scan, scans).SelectMany(x => x), 0xFF, 0xD9];

        ImageHeader.Clean(Of(ImageHeader.MaxJpegScans)).Should().NotBeNull();
        ImageHeader.Clean(Of(ImageHeader.MaxJpegScans + 1)).Should().BeNull();
        // The attack as it was run: one scan of a 4096 x 4096 picture again and again, to the size limit (each a pass over every pixel).
        var bomb = Of(AssetService.MaxAssetBytes / Scan.Length - 10);
        bomb.Length.Should().BeInRange(AssetService.MaxAssetBytes - 1024, AssetService.MaxAssetBytes);
        ImageHeader.Clean(bomb).Should().BeNull();

        ImageHeader.Clean(Of(1, ImageHeader.MaxJpegParts - 2)).Should().NotBeNull();
        ImageHeader.Clean(Of(1, ImageHeader.MaxJpegParts - 1)).Should().BeNull();
        // Parts that would not have been kept count too: nobody reads through a hundred thousand of them.
        byte[] comments = [0xFF, 0xD8, .. Enumerable.Repeat(Segment(0xFE, 1), 100_000).SelectMany(x => x), .. Frame(8), .. Scan, 0xFF, 0xD9];
        ImageHeader.Clean(comments).Should().BeNull();
    }
}
