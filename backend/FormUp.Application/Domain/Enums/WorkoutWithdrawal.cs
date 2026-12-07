namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Why a workout left other coaches' sessions; picks the wording of the unlink notification.
/// </summary>
public enum WorkoutWithdrawal
{
    /// <summary>The workout became private to its owner.</summary>
    MadePrivate = 0,

    /// <summary>The workout was deleted.</summary>
    Deleted = 1
}
