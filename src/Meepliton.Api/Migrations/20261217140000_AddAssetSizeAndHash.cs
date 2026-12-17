using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAssetSizeAndHash : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(name: "Width", table: "game_assets", type: "integer", nullable: false, defaultValue: 0);
            migrationBuilder.AddColumn<int>(name: "Height", table: "game_assets", type: "integer", nullable: false, defaultValue: 0);
            migrationBuilder.AddColumn<string>(name: "Hash", table: "game_assets", type: "text", nullable: false, defaultValue: "");

            // The validator for the ETag: the SHA-256 of the bytes, which sha256() gives in PostgreSQL 11 and later.
            // Width and height of art uploaded before this change are read from the files the next time the game's art is listed.
            migrationBuilder.Sql("""UPDATE game_assets SET "Hash" = encode(sha256("Data"), 'hex');""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "Hash", table: "game_assets");
            migrationBuilder.DropColumn(name: "Height", table: "game_assets");
            migrationBuilder.DropColumn(name: "Width", table: "game_assets");
        }
    }
}
