using System.Security.Claims;
using System.Text.RegularExpressions;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.SearchSessionTemplates;

/// <summary>
/// Searches the session library the calling trainer can read: their own sessions (any visibility)
/// plus other trainers' Public ones, with owner tab, name, level, body part, format and time filters.
/// Sorted by <c>DateCreated</c> descending (the library's default sort).
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="db">Relational context, used for owner names.</param>
internal sealed class SearchSessionTemplatesEndpoint(IMongoContext mongo, IApplicationDbContext db)
    : Endpoint<SearchSessionTemplatesRequest, SearchSessionTemplatesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/training/session-templates");
        Roles(AppRoles.Trainer);
        Description(b => b.WithName(nameof(SearchSessionTemplatesEndpoint)));
        Summary(s =>
        {
            s.Summary = "Search session templates";
            s.Description = "Returns one page of the caller's own sessions (any visibility) and other trainers' Public ones, "
                + "narrowed by owner tab, name, levels, body parts, formats (any block) and duration buckets; each filter takes repeated values, OR-ed within a filter. "
                + "The response carries per-tab counts for the same filters; the selected tab's total is also sent in the X-Total-Count header.";
            s.Response<SearchSessionTemplatesResponse>(StatusCodes.Status200OK, "One page of session templates with per-tab counts");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid paging or filter value");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SearchSessionTemplatesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);
        var builder = Builders<SessionTemplate>.Filter;

        var mine = builder.Eq(t => t.OwnerId, trainerId);
        var others = builder.Eq(t => t.Visibility, LibraryVisibility.Public) & builder.Ne(t => t.OwnerId, trainerId);
        var contentFilter = await BuildContentFilterAsync(req, ct);

        var (items, totalCount) = await this.SearchAsync(
            mongo.SessionTemplates,
            trainerId,
            t => t.Name,
            null,
            req.Page,
            req.PageSize,
            req.Owner switch
            {
                SessionOwnerTab.Mine => mine & contentFilter,
                SessionOwnerTab.Public => others & contentFilter,
                _ => contentFilter
            },
            ct);

        var tabCounts = new SearchSessionTemplatesTabCounts
        {
            Mine = await mongo.SessionTemplates.CountDocumentsAsync(mine & contentFilter, cancellationToken: ct),
            Public = await mongo.SessionTemplates.CountDocumentsAsync(others & contentFilter, cancellationToken: ct)
        };
        tabCounts.All = tabCounts.Mine + tabCounts.Public;

        var musclesByExercise = await LoadMusclesAsync(items, ct);
        var ownerNames = await LoadOwnerNamesAsync(items, trainerId, ct);
        var usageCounts = await SessionTemplateUsage.LoadCallerUsageAsync(
            mongo, trainerId, items.Select(t => t.ExternalId).ToList(), ct);

        await Send.OkAsync(new SearchSessionTemplatesResponse
        {
            Templates = items
                .Select(t => SessionTemplateSummaryDto.FromDocument(t, trainerId, musclesByExercise, ownerNames, usageCounts))
                .ToList(),
            TotalCount = totalCount,
            TabCounts = tabCounts,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }

    /// <summary>
    /// Every filter except the owner tab, so the per-tab counts and the page share one definition.
    /// A body part that resolves to no exercises matches nothing.
    /// </summary>
    private async Task<FilterDefinition<SessionTemplate>> BuildContentFilterAsync(
        SearchSessionTemplatesRequest req, CancellationToken ct)
    {
        var builder = Builders<SessionTemplate>.Filter;
        var filter = FilterDefinition<SessionTemplate>.Empty;

        if (!string.IsNullOrWhiteSpace(req.Search))
        {
            filter &= builder.Regex(t => t.Name, new BsonRegularExpression(Regex.Escape(req.Search), "i"));
        }

        if (req.Difficulties.Count > 0)
        {
            filter &= builder.In(t => t.Difficulty, req.Difficulties);
        }

        if (req.BodyParts.Count > 0)
        {
            var exerciseIds = await mongo.Exercises
                .Find(Builders<Exercise>.Filter.AnyIn(e => e.MainMuscles, req.BodyParts))
                .Project(e => e.ExternalId)
                .ToListAsync(ct);

            filter &= builder.Or(
                builder.ElemMatch(
                    t => t.StandaloneExercises,
                    Builders<SessionExercise>.Filter.In(e => e.ExerciseExternalId, exerciseIds)),
                builder.ElemMatch(
                    t => t.Workouts,
                    Builders<TrainingWorkout>.Filter.ElemMatch(
                        w => w.Exercises,
                        Builders<SessionExercise>.Filter.In(e => e.ExerciseExternalId, exerciseIds))),
                builder.ElemMatch(
                    t => t.ExerciseCopies,
                    Builders<WorkoutExerciseCopy>.Filter.AnyIn(c => c.MainMuscles, req.BodyParts)));
        }

        if (req.Formats.Count > 0)
        {
            filter &= builder.Or(req.Formats.Distinct().Select(BuildFormatFilter));
        }

        if (req.Durations.Count > 0)
        {
            filter &= builder.Or(req.Durations.Distinct().Select(BuildDurationFilter));
        }

        return filter;
    }

    /// <summary>
    /// Matches sessions where any block has the format: a workout with it, a workout with no format
    /// of its own inheriting it from the session, or a standalone exercise with it (a standalone
    /// exercise with no format counts as Standard).
    /// </summary>
    private static FilterDefinition<SessionTemplate> BuildFormatFilter(WorkoutFormat format)
    {
        var builder = Builders<SessionTemplate>.Filter;
        var workoutBuilder = Builders<TrainingWorkout>.Filter;
        var exerciseBuilder = Builders<SessionExercise>.Filter;

        var standaloneMatch = format == WorkoutFormat.Standard
            ? exerciseBuilder.Or(exerciseBuilder.Eq(e => e.Format, format), exerciseBuilder.Eq(e => e.Format, null))
            : exerciseBuilder.Eq(e => e.Format, format);

        return builder.Or(
            builder.ElemMatch(t => t.Workouts, workoutBuilder.Eq(w => w.Format, format)),
            builder.Eq(t => t.Format, format)
                & builder.ElemMatch(t => t.Workouts, workoutBuilder.Eq(w => w.Format, null)),
            builder.ElemMatch(t => t.StandaloneExercises, standaloneMatch));
    }

    /// <summary>
    /// Minute bounds of a bucket (inclusive), the same buckets the web Time filter shows.
    /// </summary>
    private static FilterDefinition<SessionTemplate> BuildDurationFilter(SessionDurationRange range) => range switch
    {
        SessionDurationRange.UpTo30 => BuildMinutesFilter(null, 30),
        SessionDurationRange.From31To45 => BuildMinutesFilter(31, 45),
        SessionDurationRange.From46To60 => BuildMinutesFilter(46, 60),
        _ => BuildMinutesFilter(61, null)
    };

    /// <summary>
    /// Range on the minutes the card shows: the coach override when set, otherwise the computed
    /// minutes. A document written before computed minutes existed matches only through an override.
    /// </summary>
    private static FilterDefinition<SessionTemplate> BuildMinutesFilter(int? min, int? max)
    {
        var builder = Builders<SessionTemplate>.Filter;

        FilterDefinition<SessionTemplate> InRange(
            System.Linq.Expressions.Expression<Func<SessionTemplate, int?>> field)
        {
            var range = FilterDefinition<SessionTemplate>.Empty;

            if (min.HasValue)
            {
                range &= builder.Gte(field, min.Value);
            }

            if (max.HasValue)
            {
                range &= builder.Lte(field, max.Value);
            }

            return range;
        }

        return builder.Or(
            builder.Ne(t => t.EstimatedDurationMinutes, null) & InRange(t => t.EstimatedDurationMinutes),
            builder.Eq(t => t.EstimatedDurationMinutes, null) & InRange(t => t.ComputedDurationMinutes));
    }

    /// <summary>
    /// One query for the main muscles of every exercise on the page.
    /// </summary>
    private async Task<Dictionary<Guid, List<MuscleGroup>>> LoadMusclesAsync(
        IReadOnlyList<SessionTemplate> templates, CancellationToken ct)
    {
        var exerciseIds = templates
            .SelectMany(t => t.AllExercises)
            .Select(e => e.ExerciseExternalId)
            .Distinct()
            .ToList();

        if (exerciseIds.Count == 0)
        {
            return [];
        }

        var exercises = await mongo.Exercises
            .Find(Builders<Exercise>.Filter.In(e => e.ExternalId, exerciseIds))
            .Project(e => new { e.ExternalId, e.MainMuscles })
            .ToListAsync(ct);

        return exercises.ToDictionary(e => e.ExternalId, e => e.MainMuscles);
    }

    /// <summary>
    /// One query for the owner names of other trainers' templates on the page.
    /// </summary>
    private async Task<Dictionary<Guid, string>> LoadOwnerNamesAsync(
        IReadOnlyList<SessionTemplate> templates, Guid trainerId, CancellationToken ct)
    {
        var ownerIds = templates
            .Select(t => t.OwnerId)
            .Where(ownerId => ownerId != trainerId)
            .Distinct()
            .ToList();

        if (ownerIds.Count == 0)
        {
            return [];
        }

        var owners = await db.Users
            .AsNoTracking()
            .Where(u => ownerIds.Contains(u.Id))
            .Select(u => new { u.Id, u.FirstName, u.LastName })
            .ToListAsync(ct);

        return owners.ToDictionary(u => u.Id, u => $"{u.FirstName} {u.LastName}".Trim());
    }
}
