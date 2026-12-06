namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Why an exercise left other coaches' workouts; picks the wording of the copy notification.
/// </summary>
public enum ExerciseWithdrawal
{
    /// <summary>The exercise became private to its owner.</summary>
    MadePrivate = 0,

    /// <summary>The exercise was deleted.</summary>
    Deleted = 1
}
