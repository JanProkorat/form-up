using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FormUp.Application.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class ReplaceOnboardingDietaryStyleWithPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "dietary_style",
                table: "client_onboarding_data");

            migrationBuilder.AddColumn<int[]>(
                name: "dietary_preferences",
                table: "client_onboarding_data",
                type: "integer[]",
                nullable: false,
                defaultValue: new int[0]);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "dietary_preferences",
                table: "client_onboarding_data");

            migrationBuilder.AddColumn<int>(
                name: "dietary_style",
                table: "client_onboarding_data",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }
    }
}
