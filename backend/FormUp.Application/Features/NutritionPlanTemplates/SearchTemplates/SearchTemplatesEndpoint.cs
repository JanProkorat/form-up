using FormUp.Application.Domain.Extensions;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.NutritionPlanTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.NutritionPlanTemplates.SearchTemplates;

/// <summary>
/// Searches nutrition plan templates: the caller's own entries at any visibility, plus every
/// nutritionist's <c>Public</c> entries. No dedicated paging validator — <see cref="LibrarySearchHelper"/>
/// already validates <c>page</c>/<c>pageSize</c>/search-term length internally.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class SearchTemplatesEndpoint(IMongoContext mongo)
    : Endpoint<SearchNutritionPlanTemplatesRequest, SearchNutritionPlanTemplatesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/nutrition/plan-templates");
        Roles(AppRoles.Nutritionist);
        Summary(s =>
        {
            s.Summary = "Search nutrition plan templates";
            s.Description = "Returns the caller's own templates at any visibility plus every Public template, filtered by goals/dietary style/week counts/meals per day/usage (each list matches any value; filters combine with AND). In-use counts only the caller's own Active plans.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SearchNutritionPlanTemplatesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var callerId = Guid.Parse(userId);

        if (await this.RespondIfCoachFeatureNotEntitledAsync(
                callerId, entitlements => entitlements.CanUsePlanTemplates,
                "The current subscription does not include nutrition plan templates.", ct))
        {
            return;
        }

        var filterBuilder = Builders<NutritionPlanTemplate>.Filter;
        var extraFilter = FilterDefinition<NutritionPlanTemplate>.Empty;

        if (req.Goals.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.Goal, req.Goals.Select(goal => (PrimaryGoal?)goal));
        }

        if (req.DietaryStyle.HasValue)
        {
            extraFilter &= filterBuilder.Eq(t => t.DietaryStyle, req.DietaryStyle.Value);
        }

        if (req.WeekCounts.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.WeekCount, req.WeekCounts);
        }

        if (req.MealsPerDay.Count > 0)
        {
            extraFilter &= filterBuilder.In(t => t.MealsPerDay, req.MealsPerDay.Select(meals => (int?)meals));
        }

        var usageByTemplate = await NutritionPlanTemplateUsage.LoadCallerUsageAsync(mongo, callerId, null, ct);

        // Both values together keep everything, so only a single distinct value narrows.
        var usages = req.Usages.Distinct().ToList();

        if (usages.Count == 1)
        {
            var usedTemplateIds = usageByTemplate.Keys.ToList();
            extraFilter &= usages[0] == NutritionTemplateUsage.InUse
                ? filterBuilder.In(t => t.ExternalId, usedTemplateIds)
                : filterBuilder.Nin(t => t.ExternalId, usedTemplateIds);
        }

        var (templates, totalCount) = await this.SearchAsync(
            mongo.NutritionPlanTemplates, callerId, t => t.Name, req.Search, req.Page, req.PageSize, extraFilter, ct);

        await Send.OkAsync(new SearchNutritionPlanTemplatesResponse
        {
            Templates = templates
                .Select(t => NutritionPlanTemplateSummaryDto.FromDocument(
                    t, callerId, usageByTemplate.GetValueOrDefault(t.ExternalId)))
                .ToList(),
            TotalCount = totalCount,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }
}
