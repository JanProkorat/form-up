using FluentAssertions;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.SessionTemplates.Shared;

namespace FormUp.Tests.Endpoints.SessionTemplates;

/// <summary>
/// The list summary counts blocks the way the editor letters them.
/// </summary>
public class SessionTemplateSummaryBlockCountTests
{
    [Fact]
    public void BlockCount_CountsWorkoutBlocksAndStandaloneRows()
    {
        var owner = Guid.NewGuid();
        var template = new SessionTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = owner,
            Name = "Mixed",
            Visibility = LibraryVisibility.Private,
            Workouts = [new TrainingWorkout { WorkoutId = Guid.NewGuid(), Name = "Block" }],
            StandaloneExercises = [new SessionExercise { ExerciseExternalId = Guid.NewGuid(), Order = 1 }],
        };

        var summary = SessionTemplateSummaryDto.FromDocument(
            template, owner, new Dictionary<Guid, List<MuscleGroup>>(), new Dictionary<Guid, string>());

        summary.BlockCount.Should().Be(2);
        summary.StandaloneExerciseCount.Should().Be(1);
    }
}
