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
    private const string SortKeyField = "sortKey";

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

        var exercises = await FetchSortedPageAsync(filter, req, language, ct);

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

    /// <summary>
    /// Matches, adds a computed sort key, sorts (name, then id, as tie-breakers) and pages in one pipeline, so
    /// paging follows the requested order. The collation is case-insensitive in the caller's language.
    /// </summary>
    private async Task<List<Exercise>> FetchSortedPageAsync(
        FilterDefinition<Exercise> filter, SearchExercisesRequest req, string? language, CancellationToken ct)
    {
        var sortLanguage = language?.ToLowerInvariant() is "cs" or "de" or "en" ? language.ToLowerInvariant() : "en";
        var descending = req.SortDirection == ExerciseSortDirection.Descending;
        var sortBuilder = Builders<Exercise>.Sort;

        SortDefinition<Exercise> Order(string field) => descending
            ? sortBuilder.Descending(field)
            : sortBuilder.Ascending(field);

        var nameKey = $"{SortKeyField}Name";
        var sort = req.SortBy == ExerciseSortField.Name
            ? sortBuilder.Combine(Order(nameKey), Order("_id"))
            : sortBuilder.Combine(Order(SortKeyField), Order(nameKey), Order("_id"));

        var addFields = new BsonDocument
        {
            [nameKey] = BuildNameKey(sortLanguage),
            [SortKeyField] = BuildSortKey(req.SortBy)
        };

        PipelineStageDefinition<Exercise, Exercise> addFieldsStage = new BsonDocument("$addFields", addFields);

        // Secondary strength compares letters only, ignoring case, for the caller's language.
        var options = new AggregateOptions { Collation = new Collation(sortLanguage, strength: CollationStrength.Secondary) };

        return await mongo.Exercises.Aggregate(options)
            .Match(filter)
            .AppendStage(addFieldsStage)
            .Sort(sort)
            .Skip((req.Page - 1) * req.PageSize)
            .Limit(req.PageSize)
            .ToListAsync(ct);
    }

    // Mirrors LocalizedNames.Resolve (preferred ?? en ?? cs ?? de), then the canonical name.
    private static BsonValue BuildNameKey(string sortLanguage) =>
        new BsonDocument("$ifNull", new BsonArray
        {
            $"$localizedNames.{sortLanguage}",
            "$localizedNames.en",
            "$localizedNames.cs",
            "$localizedNames.de",
            "$name"
        });

    private static BsonValue BuildSortKey(ExerciseSortField sortBy) => sortBy switch
    {
        // Equipment is stored as enum ints; an exercise without equipment sorts as -1.
        ExerciseSortField.Equipment => new BsonDocument("$ifNull", new BsonArray
        {
            new BsonDocument("$arrayElemAt", new BsonArray { "$equipment", 0 }),
            -1
        }),
        ExerciseSortField.Category => "$category",
        ExerciseSortField.Library => "$visibility",
        _ => "$name"
    };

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

        if (req.BodyParts.Count > 0)
        {
            filter &= filterBuilder.Or(
                filterBuilder.AnyIn(e => e.MainMuscles, req.BodyParts),
                filterBuilder.AnyIn(e => e.AlsoWorkedMuscles, req.BodyParts));
        }

        if (req.Equipment.Count > 0)
        {
            filter &= filterBuilder.AnyIn(e => e.Equipment, req.Equipment);
        }

        if (req.Categories.Count > 0)
        {
            filter &= filterBuilder.In(e => e.Category, req.Categories);
        }

        if (req.Difficulties.Count > 0)
        {
            filter &= filterBuilder.In(e => e.Difficulty, req.Difficulties);
        }

        if (req.Owners.Count > 0)
        {
            filter &= filterBuilder.Or(req.Owners.Distinct().Select(owner => OwnerFilter(owner, scope.UserId)));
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
