using FluentAssertions;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;

namespace FormUp.Tests.Services;

/// <summary>
/// Tests for <see cref="ClientAllergyMapping"/>.
/// </summary>
public class ClientAllergyMappingTests
{
    [Theory]
    [InlineData("lactose", new[] { Allergen.Milk })]
    [InlineData("Laktóza", new[] { Allergen.Milk })]
    [InlineData("Laktose", new[] { Allergen.Milk })]
    [InlineData("gluten", new[] { Allergen.Gluten })]
    [InlineData("Lepek", new[] { Allergen.Gluten })]
    [InlineData("nuts", new[] { Allergen.Peanuts, Allergen.TreeNuts })]
    [InlineData("Ořechy", new[] { Allergen.Peanuts, Allergen.TreeNuts })]
    [InlineData("Nüsse", new[] { Allergen.Peanuts, Allergen.TreeNuts })]
    [InlineData("Eier", new[] { Allergen.Eggs })]
    [InlineData("shellfish", new[] { Allergen.Crustaceans, Allergen.Molluscs })]
    [InlineData("Korýši", new[] { Allergen.Crustaceans, Allergen.Molluscs })]
    [InlineData("Schalentiere", new[] { Allergen.Crustaceans, Allergen.Molluscs })]
    [InlineData("Krebstiere", new[] { Allergen.Crustaceans })]
    [InlineData("treenuts", new[] { Allergen.TreeNuts })]
    [InlineData("Skořápkové plody", new[] { Allergen.TreeNuts })]
    [InlineData("Tree nuts", new[] { Allergen.TreeNuts })]
    [InlineData("SÓJA", new[] { Allergen.Soy })]
    [InlineData("Sesam", new[] { Allergen.Sesame })]
    [InlineData("Vlčí bob", new[] { Allergen.Lupin })]
    [InlineData("Měkkýši", new[] { Allergen.Molluscs })]
    [InlineData("Hořčice", new[] { Allergen.Mustard })]
    [InlineData("Sulfite", new[] { Allergen.Sulphites })]
    [InlineData("Fisch", new[] { Allergen.Fish })]
    [InlineData("Erdnüsse", new[] { Allergen.Peanuts })]
    [InlineData("Sellerie", new[] { Allergen.Celery })]
    public void Map_KnownToken_ReturnsAllergens(string stored, Allergen[] expected)
    {
        ClientAllergyMapping.Map(stored).Should().Equal(expected);
    }

    [Fact]
    public void Map_MixedList_IsDistinctTrimmedAndInEnumOrder()
    {
        ClientAllergyMapping.Map("Laktóza, nuts ,unknownthing")
            .Should().Equal(Allergen.Peanuts, Allergen.Milk, Allergen.TreeNuts);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("none")]
    [InlineData("something else, ,")]
    public void Map_NothingRecognised_ReturnsEmpty(string? stored)
    {
        ClientAllergyMapping.Map(stored).Should().BeEmpty();
    }
}
