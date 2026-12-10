using FastEndpoints;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

/// <summary>
/// Request for searching the workout library the calling trainer can read.
/// </summary>
public class ListWorkoutTemplatesRequest
{
    /// <summary>Page number (1-based). Defaults to 1.</summary>
    public int Page { get; set; } = 1;

    /// <summary>Page size. Defaults to 50.</summary>
    public int PageSize { get; set; } = 50;

    /// <summary>Free-text search on the workout name.</summary>
    [BindFrom("q")]
    public string? Query { get; set; }

    /// <summary>Which workouts to show. Defaults to <see cref="WorkoutOwnerTab.All"/>.</summary>
    public WorkoutOwnerTab Owner { get; set; } = WorkoutOwnerTab.All;

    /// <summary>
    /// Filter by workout format: matches ANY of these. Standard also matches workouts with no format
    /// set. Bound from the repeated <c>format</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("format")]
    public List<WorkoutFormat> Formats { get; set; } = [];

    /// <summary>
    /// Filter by body part: matches workouts with an exercise whose main muscles include ANY of
    /// these. Bound from the repeated <c>bodyPart</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("bodyPart")]
    public List<MuscleGroup> BodyParts { get; set; } = [];

    /// <summary>
    /// Filter by equipment: matches workouts with an exercise that needs ANY of these. Bound from
    /// the repeated <c>equipment</c> query param. Empty applies no filter.
    /// </summary>
    [BindFrom("equipment")]
    public List<ExerciseEquipment> Equipment { get; set; } = [];

    /// <summary>
    /// Filter by the caller's own training tags: matches workouts carrying ANY of them (max 20).
    /// Ids the caller does not own match nothing.
    /// </summary>
    public List<Guid> TagIds { get; set; } = [];
}
