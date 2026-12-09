namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Controls who can see a custom food item.
/// </summary>
public enum FoodVisibility
{
    /// <summary>
    /// Visible to all nutritionists.
    /// </summary>
    Public = 0,

    /// <summary>
    /// Visible only to the nutritionist who created it.
    /// </summary>
    Private = 1,

    /// <summary>
    /// Created by a client for their own logging; visible to that client and to a coach with a live
    /// nutrition link to them. Never offered through the coach library.
    /// </summary>
    ClientOwned = 2
}
