using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data.MongoDb;

namespace FormUp.Application.Features.TrainingPlanTemplates.Shared;

/// <summary>
/// Builds a <see cref="TrainingPlanTemplateDetailDto"/> including the values that need a
/// database read beyond the template itself (client count, exercise body parts).
/// </summary>
public static class TrainingPlanTemplateDetailLoader
{
    /// <summary>
    /// Loads the caller's client count for the template and the main muscles of every exercise
    /// in its week tree, then maps the document to the detail DTO.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="template">The template document to map.</param>
    /// <param name="callerId">Id of the authenticated caller.</param>
    /// <param name="ct">Cancellation token.</param>
    public static async Task<TrainingPlanTemplateDetailDto> LoadAsync(
        IMongoContext mongo, TrainingPlanTemplate template, Guid callerId, CancellationToken ct)
    {
        var usage = await TrainingPlanTemplateUsage.LoadCallerUsageAsync(mongo, callerId, template.ExternalId, ct);
        var bodyParts = await ExerciseBodyPartsLoader.LoadAsync(mongo, template.Weeks.SelectMany(week => week.Days), ct);

        return TrainingPlanTemplateDetailDto.FromDocument(
            template, callerId, usage.GetValueOrDefault(template.ExternalId), bodyParts);
    }
}
