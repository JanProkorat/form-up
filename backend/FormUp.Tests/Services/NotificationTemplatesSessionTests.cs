using FluentAssertions;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Services;

namespace FormUp.Tests.Services;

/// <summary>
/// Wording of the session notifications in each language: the exercise copy and the unlinked workout.
/// </summary>
public class NotificationTemplatesSessionTests
{
    private static readonly Dictionary<string, string> ExerciseParameters = new()
    {
        ["exerciseName"] = "Bench press",
        ["sessionNames"] = "Upper day, Full body",
        ["privateSessionNames"] = "Upper day",
    };

    private static readonly Dictionary<string, string> WorkoutParameters = new()
    {
        ["workoutNames"] = "Push finisher",
        ["privateSessionNames"] = "Upper day",
    };

    [Theory]
    [InlineData("en", null, "no longer shared", "no longer public")]
    [InlineData("cs", null, "už není sdílený", "už nejsou veřejné")]
    [InlineData("de", null, "nicht mehr geteilt", "nicht mehr öffentlich")]
    [InlineData("en", "deleted", "was deleted", null)]
    [InlineData("cs", "deletedMadePrivate", "byl smazán", "už nejsou veřejné")]
    [InlineData("de", "deleted", "gelöscht", null)]
    public void Resolve_ExerciseCopied_InterpolatesEverythingAndNamesSessions(
        string language, string? variant, string expectedFragment, string? movedFragment)
    {
        var effectiveVariant = variant ?? (movedFragment is null ? null : NotificationTemplates.SessionExerciseCopiedMadePrivate);
        var (title, body) = NotificationTemplates.Resolve(
            NotificationType.SessionExerciseCopied, language, ExerciseParameters, effectiveVariant);

        $"{title} {body}".Should().Contain(expectedFragment);
        body.Should().Contain("Bench press").And.Contain("Upper day, Full body").And.NotContain("{");

        if (movedFragment is not null)
        {
            body.Should().Contain(movedFragment);
        }
    }

    [Fact]
    public void Resolve_CzechSessionCopy_CannotBeMistakenForTheWorkoutCopyNotification()
    {
        var workoutParameters = new Dictionary<string, string>
        {
            ["exerciseName"] = "Bench press",
            ["workoutNames"] = "Push day",
        };

        var (sessionTitle, sessionBody) = NotificationTemplates.Resolve(
            NotificationType.SessionExerciseCopied, "cs", ExerciseParameters);
        var (workoutTitle, _) = NotificationTemplates.Resolve(
            NotificationType.WorkoutExerciseCopied, "cs", workoutParameters);

        sessionTitle.Should().NotBe(workoutTitle);
        sessionBody.Should().Contain("knihovny Tréninkové jednotky");
        $"{sessionTitle} {sessionBody}".ToLowerInvariant().Should().NotContain("kouč");
    }

    [Theory]
    [InlineData("en", null, "no longer shared")]
    [InlineData("cs", null, "už není sdílený")]
    [InlineData("de", null, "nicht mehr geteilt")]
    [InlineData("en", "deleted", "was deleted")]
    [InlineData("cs", "deleted", "byl smazán")]
    [InlineData("de", "deleted", "wurde gelöscht")]
    public void Resolve_WorkoutUnlinked_NamesTheWorkoutsAndTheSessionsMovedToPrivate(
        string language, string? variant, string titleFragment)
    {
        var (title, body) = NotificationTemplates.Resolve(
            NotificationType.SessionWorkoutUnlinked, language, WorkoutParameters, variant);

        title.Should().Contain(titleFragment);
        body.Should().Contain("Push finisher").And.Contain("Upper day").And.NotContain("{");
        $"{title} {body}".ToLowerInvariant().Should().NotContain("kouč");
    }

    [Fact]
    public void Resolve_German_AddressesTheReaderFormally()
    {
        var (_, body) = NotificationTemplates.Resolve(
            NotificationType.SessionWorkoutUnlinked, "de", WorkoutParameters);

        body.Should().Contain("Ihre").And.NotContain(" deine");
    }
}
