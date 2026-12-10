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
    /// Filter by body part: matches exercises with ANY of these muscles among the main or the
    /// also-worked muscles. Bound from the repeated <c>bodyPart</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("bodyPart")]
    public List<MuscleGroup> BodyParts { get; set; } = [];

    /// <summary>
    /// Filter by required equipment: matches exercises whose equipment list contains ANY of these.
    /// Bound from the repeated <c>equipment</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("equipment")]
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>
    /// Filter by exercise category: matches ANY of these. Bound from the repeated <c>category</c>
    /// query param. Empty applies no filter.
    /// </summary>
    [BindFrom("category")]
    public List<ExerciseCategory> Categories { get; set; } = [];

    /// <summary>
    /// Filter by difficulty level: matches ANY of these. Bound from the repeated <c>difficulty</c>
    /// query param. Empty applies no filter.
    /// </summary>
    [BindFrom("difficulty")]
    public List<ExerciseDifficulty> Difficulties { get; set; } = [];

    /// <summary>
    /// Filter by owner, unioned: System is built-in exercises, Mine the caller's own (private or
    /// shared), Shared what other coaches shared. Bound from the repeated <c>owner</c> query param.
    /// Empty applies no filter.
    /// </summary>
    [BindFrom("owner")]
    public List<ExerciseVisibility> Owners { get; set; } = [];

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
