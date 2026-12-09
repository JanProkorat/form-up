using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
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
            s.Description = "Returns the caller's own templates at any visibility plus every Public template, filtered by goal/difficulty/week count/week range/days per week/in use. In-use counts only the caller's own Draft or Active plans.";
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
        FilterDefinition<TrainingPlanTemplate>? extraFilter = null;

        if (req.Goal.HasValue)
        {
            extraFilter = filterBuilder.Eq(t => t.Goal, req.Goal.Value);
        }

        if (req.Difficulty.HasValue)
        {
            var difficultyFilter = filterBuilder.Eq(t => t.Difficulty, req.Difficulty.Value);
            extraFilter = extraFilter is null ? difficultyFilter : extraFilter & difficultyFilter;
        }

        if (req.WeekCount.HasValue)
        {
            var weekCountFilter = filterBuilder.Eq(t => t.WeekCount, req.WeekCount.Value);
            extraFilter = extraFilter is null ? weekCountFilter : extraFilter & weekCountFilter;
        }

        if (req.MinWeeks.HasValue)
        {
            var minWeeksFilter = filterBuilder.Gte(t => t.WeekCount, req.MinWeeks.Value);
            extraFilter = extraFilter is null ? minWeeksFilter : extraFilter & minWeeksFilter;
        }

        if (req.MaxWeeks.HasValue)
        {
            var maxWeeksFilter = filterBuilder.Lte(t => t.WeekCount, req.MaxWeeks.Value);
            extraFilter = extraFilter is null ? maxWeeksFilter : extraFilter & maxWeeksFilter;
        }

        if (req.DaysPerWeek.HasValue)
        {
            var daysPerWeekFilter = filterBuilder.Eq(t => t.DaysPerWeek, req.DaysPerWeek.Value);
            extraFilter = extraFilter is null ? daysPerWeekFilter : extraFilter & daysPerWeekFilter;
        }

        var usageByTemplate = await TrainingPlanTemplateUsage.LoadCallerUsageAsync(mongo, callerId, null, ct);

        if (req.InUse.HasValue)
        {
            var usedTemplateIds = usageByTemplate.Keys.ToList();
            var inUseFilter = req.InUse.Value
                ? filterBuilder.In(t => t.ExternalId, usedTemplateIds)
                : filterBuilder.Nin(t => t.ExternalId, usedTemplateIds);
            extraFilter = extraFilter is null ? inUseFilter : extraFilter & inUseFilter;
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
}
