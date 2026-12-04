using System.Security.Claims;
using System.Text.RegularExpressions;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.SearchExercises;

/// <summary>
/// Searches exercises by name with optional filters for body part, equipment, category, difficulty, and owner.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class SearchExercisesEndpoint(IMongoContext mongo) : Endpoint<SearchExercisesRequest, SearchExercisesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/exercises/search");
        Summary(s =>
        {
            s.Summary = "Search exercises";
            s.Description = "Fulltext search across exercise database with optional filters and pagination.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SearchExercisesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var language = HttpContext.Request.Headers.AcceptLanguage.FirstOrDefault()?.Split(',').FirstOrDefault()?.Split('-').FirstOrDefault();

        // The tag gate needs an async assignment lookup, so the tagged exercise ids are resolved
        // here and fed into the filter ahead of the count. An empty resolved set matches nothing.
        List<Guid>? taggedExerciseIds = null;

        if (req.TagIds.Count > 0)
        {
            taggedExerciseIds = scope.SystemOnly
                ? []
                : await TrainingTagLookup.FindExerciseIdsWithAnyTagAsync(mongo, scope.UserId, req.TagIds, ct);
        }

        var filter = BuildFilter(req, scope, language, taggedExerciseIds);

        var totalCount = await mongo.Exercises.CountDocumentsAsync(filter, cancellationToken: ct);

        HttpContext.Response.Headers["X-Total-Count"] = totalCount.ToString();

        var findOptions = new FindOptions<Exercise>
        {
            Sort = Builders<Exercise>.Sort.Ascending(e => e.Name).Ascending(e => e.ExternalId),
            Skip = (req.Page - 1) * req.PageSize,
            Limit = req.PageSize
        };

        using var cursor = await mongo.Exercises.FindAsync(filter, findOptions, ct);
        var exercises = await cursor.ToListAsync(ct);

        var tagsByExercise = scope.SystemOnly
            ? []
            : await TrainingTagLookup.GetTagsByExerciseIdAsync(
                mongo, scope.UserId, exercises.Select(e => e.ExternalId).ToList(), ct);

        await Send.OkAsync(new SearchExercisesResponse
        {
            Exercises = exercises
                .Select(e => ExerciseSummary.FromDocument(
                    e, scope, language, tagsByExercise.GetValueOrDefault(e.ExternalId)))
                .ToList(),
            TotalCount = totalCount,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }

    private static FilterDefinition<Exercise> BuildFilter(
        SearchExercisesRequest req, LibraryCallerScope scope, string? language, List<Guid>? taggedExerciseIds)
    {
        var filterBuilder = Builders<Exercise>.Filter;
        var filter = filterBuilder.Eq(e => e.IsActive, true) & scope.ExerciseFilter();

        if (taggedExerciseIds is not null)
        {
            filter &= filterBuilder.In(e => e.ExternalId, taggedExerciseIds);
        }

        if (!string.IsNullOrWhiteSpace(req.Query))
        {
            var regex = new BsonRegularExpression(Regex.Escape(req.Query), "i");

            var nameFilters = new List<FilterDefinition<Exercise>>
            {
                filterBuilder.Regex(e => e.Name, regex)
            };

            var localizedField = language?.ToLowerInvariant() switch
            {
                "en" => "localizedNames.en",
                "cs" => "localizedNames.cs",
                "de" => "localizedNames.de",
                _ => null
            };

            if (localizedField is not null)
            {
                nameFilters.Add(filterBuilder.Regex(localizedField, regex));
            }

            filter &= filterBuilder.Or(nameFilters);
        }

        if (req.BodyPart.HasValue)
        {
            filter &= filterBuilder.Or(
                filterBuilder.AnyEq(e => e.MainMuscles, req.BodyPart.Value),
                filterBuilder.AnyEq(e => e.AlsoWorkedMuscles, req.BodyPart.Value));
        }

        if (req.Equipment.HasValue)
        {
            filter &= filterBuilder.AnyEq(e => e.Equipment, req.Equipment.Value);
        }

        if (req.Category.HasValue)
        {
            filter &= filterBuilder.Eq(e => e.Category, req.Category.Value);
        }

        if (req.Difficulty.HasValue)
        {
            filter &= filterBuilder.Eq(e => e.Difficulty, req.Difficulty.Value);
        }

        if (req.Owner.HasValue)
        {
            filter &= OwnerFilter(req.Owner.Value, scope.UserId);
        }

        return filter;
    }

    private static FilterDefinition<Exercise> OwnerFilter(ExerciseVisibility owner, Guid callerId)
    {
        var filterBuilder = Builders<Exercise>.Filter;

        return owner switch
        {
            ExerciseVisibility.System => filterBuilder.Eq(e => e.Visibility, ExerciseVisibility.System),
            ExerciseVisibility.Mine => filterBuilder.Eq(e => e.TrainerId, callerId)
                & filterBuilder.Ne(e => e.Visibility, ExerciseVisibility.System),
            _ => filterBuilder.Eq(e => e.Visibility, ExerciseVisibility.Shared)
                & filterBuilder.Ne(e => e.TrainerId, callerId)
        };
    }
}
