namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Sort direction for an <see cref="ExerciseSortField"/>. Named to avoid ambiguity with
/// <c>MongoDB.Driver.SortDirection</c>.
/// </summary>
public enum ExerciseSortDirection
{
    /// <summary>Lowest/earliest first.</summary>
    Ascending,

    /// <summary>Highest/latest first.</summary>
    Descending
}
