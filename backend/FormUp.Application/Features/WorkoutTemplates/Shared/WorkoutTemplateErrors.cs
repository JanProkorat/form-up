using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Extensions;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// The workout-template feature's single pinned <see cref="LibraryDenial"/>. A missing template and
/// another trainer's private template share the same 404 body, so the two cannot be told apart.
/// </summary>
internal static class WorkoutTemplateErrors
{
    /// <summary>
    /// The workout-template 404/403/409 denial strings.
    /// </summary>
    internal static readonly LibraryDenial Denial = new(
        ErrorCodes.WorkoutTemplateNotFound,
        "Workout template not found.",
        ErrorCodes.WorkoutTemplateNotOwned,
        "Workout template belongs to another trainer.",
        ErrorCodes.WorkoutTemplateVersionConflict,
        "Workout template was modified by another request.");
}
