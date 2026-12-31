namespace FormUp.Application.Domain.Interfaces;

/// <summary>
/// How much of one nutrition plan's planned meals the client ate.
/// </summary>
/// <param name="PlannedMeals">Meals the plan's published weeks schedule up to the last day scored.</param>
/// <param name="EatenShare">Sum of the eaten share of those meals; a partly eaten meal adds a fraction.</param>
public sealed record PlanMealCompliance(int PlannedMeals, decimal EatenShare);
