using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlanTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlanTemplates.SearchTemplates;

/// <summary>
/// Searches training plan templates: the caller's own entries at any visibility, plus every
/// trainer's <c>Public</c> entries. No dedicated paging validator — <see cref="LibrarySearchHelper"/>
/// already validates <c>page</c>/<c>pageSize</c>/search-term length internally.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class SearchTrainingPlanTemplatesEndpoint(IMongoContext mongo)
    : Endpoint<SearchTrainingPlanTemplatesRequest, SearchTrainingPlanTemplatesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/training/plan-templates");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Search training plan templates";
            s.Description = "Returns the caller's own templates at any visibility plus every Public template, filtered by goals, difficulties, length buckets, days per week and usage; each filter takes repeated values, OR-ed within a filter. In-use counts only the caller's own Draft or Active plans.";
            s.Response<SearchTrainingPlanTemplatesResponse>(StatusCodes.Status200OK, "Page of templates");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid filter or paging value");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SearchTrainingPlanTemplatesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var callerId = Guid.Parse(userId);

        var filterBuilder = Builders<TrainingPlanTemplate>.Filter;
        var extraFilter = FilterDefinition<TrainingPlanTemplate>.Empty;

        if (req.Goals.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.Goal, req.Goals.Select(goal => (TrainingTemplateGoal?)goal));
        }

        if (req.Difficulties.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.Difficulty, req.Difficulties.Select(level => (ExerciseDifficulty?)level));
        }

        if (req.Lengths.Count > 0)
        {
            extraFilter &= filterBuilder.Or(req.Lengths.Distinct().Select(BuildLengthFilter));
        }

        if (req.DaysPerWeek.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.DaysPerWeek, req.DaysPerWeek);
        }

        var usageByTemplate = await TrainingPlanTemplateUsage.LoadCallerUsageAsync(mongo, callerId, null, ct);

        // Both values together keep everything, so only a single distinct value narrows.
        var usages = req.Usages.Distinct().ToList();

        if (usages.Count == 1)
        {
            var usedTemplateIds = usageByTemplate.Keys.ToList();
            extraFilter &= usages[0] == TrainingTemplateUsage.InUse
                ? filterBuilder.In(t => t.ExternalId, usedTemplateIds)
                : filterBuilder.Nin(t => t.ExternalId, usedTemplateIds);
        }

        var (templates, totalCount) = await this.SearchAsync(
            mongo.TrainingPlanTemplates, callerId, t => t.Name, req.Search, req.Page, req.PageSize, extraFilter, ct);

        await Send.OkAsync(new SearchTrainingPlanTemplatesResponse
        {
            Templates = templates
                .Select(t => TrainingPlanTemplateSummaryDto.FromDocument(
                    t, callerId, usageByTemplate.GetValueOrDefault(t.ExternalId)))
                .ToList(),
            TotalCount = totalCount,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }

    private static FilterDefinition<TrainingPlanTemplate> BuildLengthFilter(TrainingTemplateLengthRange range)
    {
        var filterBuilder = Builders<TrainingPlanTemplate>.Filter;

        return range switch
        {
            TrainingTemplateLengthRange.UpTo4 => filterBuilder.Lte(t => t.WeekCount, 4),
            TrainingTemplateLengthRange.From5To8 => filterBuilder.Gte(t => t.WeekCount, 5) & filterBuilder.Lte(t => t.WeekCount, 8),
            TrainingTemplateLengthRange.From9To12 => filterBuilder.Gte(t => t.WeekCount, 9) & filterBuilder.Lte(t => t.WeekCount, 12),
            _ => filterBuilder.Gte(t => t.WeekCount, 13)
        };
    }
}
