using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Exercises.SearchExercises;

/// <summary>
/// Request model for searching exercises.
/// </summary>
public class SearchExercisesRequest
{
    /// <summary>
    /// Free-text search query.
    /// </summary>
    [BindFrom("q")]
    public string? Query { get; set; }

    /// <summary>
    /// Filter by body part: matches exercises with this muscle among the main or the also-worked muscles.
    /// </summary>
    public MuscleGroup? BodyPart { get; set; }

    /// <summary>
    /// Filter by required equipment: matches exercises whose equipment list contains it.
    /// </summary>
    public ExerciseEquipment? Equipment { get; set; }

    /// <summary>
    /// Filter by exercise category.
    /// </summary>
    public ExerciseCategory? Category { get; set; }

    /// <summary>
    /// Filter by difficulty level.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Filter by owner. System: built-in exercises. Mine: the caller's own, private or shared.
    /// Shared: exercises other coaches shared.
    /// </summary>
    public ExerciseVisibility? Owner { get; set; }

    /// <summary>
    /// Filter by the caller's own training tags: matches exercises carrying ANY of them (max 20).
    /// Ids the caller does not own match nothing.
    /// </summary>
    public List<Guid> TagIds { get; set; } = [];

    /// <summary>
    /// Column to sort by. Defaults to <see cref="ExerciseSortField.Name"/>.
    /// </summary>
    public ExerciseSortField SortBy { get; set; } = ExerciseSortField.Name;

    /// <summary>
    /// Direction for <see cref="SortBy"/>. Defaults to <see cref="ExerciseSortDirection.Ascending"/>.
    /// </summary>
    public ExerciseSortDirection SortDirection { get; set; } = ExerciseSortDirection.Ascending;

    /// <summary>
    /// Page number (1-based). Defaults to 1.
    /// </summary>
    public int Page { get; set; } = 1;

    /// <summary>
    /// Number of items per page. Defaults to 20.
    /// </summary>
    public int PageSize { get; set; } = 20;
}
