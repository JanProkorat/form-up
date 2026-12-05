namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Sortable columns on the Exercises page's search.
/// </summary>
public enum ExerciseSortField
{
    /// <summary>Sorts by the name the caller sees, case-insensitively, in the caller's language collation.</summary>
    Name,

    /// <summary>Sorts by the first equipment item; exercises without equipment come first.</summary>
    Equipment,

    /// <summary>Sorts by category, in enum order.</summary>
    Category,

    /// <summary>Sorts by library (visibility): Mine, Shared, System.</summary>
    Library
}
