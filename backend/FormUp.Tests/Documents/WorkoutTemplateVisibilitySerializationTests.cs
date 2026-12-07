using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;

namespace FormUp.Tests.Documents;

/// <summary>
/// Proves a stored workout template without a <c>visibility</c> field reads as Private, never Public.
/// No Docker required.
/// </summary>
public class WorkoutTemplateVisibilitySerializationTests
{
    [Fact]
    public void Visibility_FieldAbsent_DeserializesToPrivate()
    {
        // Start from Public so a fallback to default(T) through another path cannot pass by accident.
        var document = new WorkoutTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerTrainerId = Guid.NewGuid(),
            Name = "Legacy workout",
            Visibility = LibraryVisibility.Public
        }.ToBsonDocument();
        document.Remove("visibility");

        BsonSerializer.Deserialize<WorkoutTemplate>(document).Visibility.Should().Be(LibraryVisibility.Private);
    }

    [Theory]
    [InlineData(LibraryVisibility.Private, "Private")]
    [InlineData(LibraryVisibility.Public, "Public")]
    public void Visibility_RoundTripsAsString(LibraryVisibility visibility, string expectedStoredValue)
    {
        var document = new WorkoutTemplate { Name = "Workout", Visibility = visibility }.ToBsonDocument();

        document["visibility"].AsString.Should().Be(expectedStoredValue);
        BsonSerializer.Deserialize<WorkoutTemplate>(document).Visibility.Should().Be(visibility);
    }
}
