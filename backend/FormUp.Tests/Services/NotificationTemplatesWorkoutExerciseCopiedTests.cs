using FluentAssertions;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Services;

namespace FormUp.Tests.Services;

/// <summary>
/// Wording of the "exercise made private, your workouts keep a copy" notification in each language.
/// </summary>
public class NotificationTemplatesWorkoutExerciseCopiedTests
{
    private static readonly Dictionary<string, string> Parameters = new()
    {
        ["exerciseName"] = "Bench press",
        ["workoutNames"] = "Push day, Chest finisher",
    };

    [Theory]
    [InlineData("en", "no longer shared")]
    [InlineData("cs", "už není sdílený")]
    [InlineData("de", "nicht mehr geteilt")]
    public void Resolve_EachLanguage_InterpolatesExerciseAndWorkoutNames(string language, string titleFragment)
    {
        var (title, body) = NotificationTemplates.Resolve(NotificationType.WorkoutExerciseCopied, language, Parameters);

        title.Should().Contain(titleFragment);
        body.Should().Contain("Bench press").And.Contain("Push day, Chest finisher");
        body.Should().NotContain("{");
    }

    [Fact]
    public void Resolve_Czech_UsesTrenerNeverKouc()
    {
        var (title, body) = NotificationTemplates.Resolve(NotificationType.WorkoutExerciseCopied, "cs", Parameters);

        $"{title} {body}".ToLowerInvariant().Should().NotContain("kouč");
    }

    [Fact]
    public void Resolve_German_AddressesTheReaderFormally()
    {
        var (_, body) = NotificationTemplates.Resolve(NotificationType.WorkoutExerciseCopied, "de", Parameters);

        body.Should().Contain("Ihre").And.NotContain(" deine");
    }

    [Fact]
    public void Resolve_UnknownLanguage_FallsBackToEnglish()
    {
        var (title, _) = NotificationTemplates.Resolve(NotificationType.WorkoutExerciseCopied, "fr", Parameters);

        title.Should().Be("Exercise is no longer shared");
    }

    [Theory]
    [InlineData("en", "no longer public")]
    [InlineData("cs", "už nejsou veřejné")]
    [InlineData("de", "nicht mehr öffentlich")]
    public void Resolve_MadePrivateVariant_ListsTheMovedWorkouts(string language, string fragment)
    {
        var parameters = new Dictionary<string, string>(Parameters) { ["privateWorkoutNames"] = "Push day" };

        var (_, body) = NotificationTemplates.Resolve(
            NotificationType.WorkoutExerciseCopied, language, parameters, NotificationTemplates.WorkoutExerciseCopiedMadePrivate);

        body.Should().Contain(fragment).And.Contain("Push day").And.NotContain("{");
        body.ToLowerInvariant().Should().NotContain("kouč");
    }

    [Theory]
    [InlineData("en", "was deleted", "no longer public")]
    [InlineData("cs", "byl smazán", "už nejsou veřejné")]
    [InlineData("de", "wurde gelöscht", "nicht mehr öffentlich")]
    public void Resolve_DeletedVariants_SayDeletedAndOnlyTheMadePrivateOneListsMovedWorkouts(
        string language, string deletedFragment, string movedFragment)
    {
        var parameters = new Dictionary<string, string>(Parameters) { ["privateWorkoutNames"] = "Push day" };

        var (_, plain) = NotificationTemplates.Resolve(
            NotificationType.WorkoutExerciseCopied, language, parameters, NotificationTemplates.WorkoutExerciseCopiedDeleted);
        var (_, moved) = NotificationTemplates.Resolve(
            NotificationType.WorkoutExerciseCopied, language, parameters, NotificationTemplates.WorkoutExerciseCopiedDeletedMadePrivate);

        plain.Should().Contain(deletedFragment).And.Contain("Bench press").And.Contain("Push day, Chest finisher")
            .And.NotContain(movedFragment).And.NotContain("{");
        moved.Should().Contain(deletedFragment).And.Contain(movedFragment).And.NotContain("{");
        $"{plain} {moved}".ToLowerInvariant().Should().NotContain("kouč");
    }
}
