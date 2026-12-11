using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.WorkoutTemplates.Shared;

/// <summary>
/// The exercise fields <see cref="WorkoutFormatRules"/> reads, so create and update requests can
/// share one rule set.
/// </summary>
/// <param name="Order">Display order within the workout.</param>
/// <param name="Format">The exercise's own format override.</param>
/// <param name="Slots">EMOM minutes or Tabata rounds the exercise runs in.</param>
/// <param name="SupersetGroup">Superset group number.</param>
/// <param name="Goal">Free-text Tabata goal.</param>
/// <param name="SetCount">Number of sets the exercise lists.</param>
public readonly record struct WorkoutFormatExercise(
    int Order,
    WorkoutFormat? Format,
    List<int>? Slots,
    int? SupersetGroup,
    string? Goal = null,
    int SetCount = 0);
