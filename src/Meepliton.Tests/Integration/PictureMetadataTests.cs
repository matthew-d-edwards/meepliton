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

    [Theory]
    [InlineData(1)]
    [InlineData(6)]
    public void A_photo_loses_where_it_was_taken_and_stays_the_right_way_up(byte orientation)
    {
        var clean = ImageHeader.Clean(Photo(orientation));
        Text(clean).Should().NotContain("GPS-HERE");
        ImageHeader.Read(clean).Should().Be((32, 16));
        Text(clean).Contains("Exif").Should().Be(orientation != 1);
        if (orientation != 1) Text(ImageHeader.Clean(clean)).Should().Be(Text(clean));
    }

    [Fact]
    public void A_png_loses_its_notes_and_an_animated_one_is_known()
    {
        var clean = ImageHeader.Clean(TestImages.PngOf(("tEXt", "GPS-HERE"), ("IDAT", "pixels"), ("eXIf", "GPS-HERE")));
        Text(clean).Should().NotContain("GPS-HERE").And.Contain("pixels");
        ImageHeader.IsAnimated(clean).Should().BeFalse();
        ImageHeader.IsAnimated(TestImages.PngOf(("acTL", "12345678"), ("IDAT", "pixels"))).Should().BeTrue();
    }

    [Fact]
    public void A_second_image_behind_the_first_is_cut_off_and_every_scan_of_the_first_is_kept()
    {
        // Two scans (as a progressive picture has), with a stuffed FF and a restart inside, then the end and a whole second photo.
        byte[] scans = [0xFF, 0xDA, 0, 2, (byte)'o', (byte)'n', (byte)'e', 0xFF, 0x00, 0xFF, 0xD0, 0xFF, 0xDA, 0, 2, (byte)'t', (byte)'w', (byte)'o', 0xFF, 0xD9];
        byte[] whole = [.. TestImages.Jpeg(32, 16), .. scans];
        ImageHeader.Clean([.. whole, .. Photo(6), .. "trailer"u8]).Should().Equal(whole);
    }

    [Fact]
    public void A_stray_byte_before_the_metadata_does_not_keep_it()
    {
        var photo = Photo(1);
        Text(ImageHeader.Clean([.. photo[..2], 0xFF, 0x01, 0x00, .. photo[2..]])).Should().NotContain("GPS-HERE");
    }

    [Fact]
    public void A_png_ends_at_its_end_and_a_webp_at_the_length_it_gives()
    {
        var png = TestImages.PngOf(("IDAT", "pixels"), ("IEND", ""));
        ImageHeader.Clean([.. png, .. TestImages.PngOf(("tEXt", "GPS-HERE"))]).Should().Equal(png);
        ImageHeader.Clean([.. png, .. "GPS"u8]).Should().Equal(png);
        var webp = TestImages.WebpLossy();
        webp[4] = (byte)(webp.Length - 8);
        Text(ImageHeader.Clean([.. webp, .. "GPS-HERE"u8])).Should().NotContain("GPS-HERE");
    }

    [Fact]
    public void The_word_for_pixels_inside_a_note_does_not_hide_that_a_png_moves() =>
        ImageHeader.IsAnimated(TestImages.PngOf(("tEXt", "IDAT"), ("acTL", "12345678"), ("IDAT", "pixels"))).Should().BeTrue();
}
