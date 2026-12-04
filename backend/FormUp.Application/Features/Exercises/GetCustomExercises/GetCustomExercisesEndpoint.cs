using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.GetCustomExercises;

/// <summary>
/// Retrieves a paginated list of custom exercises created by the authenticated trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class GetCustomExercisesEndpoint(IMongoContext mongo) : Endpoint<GetCustomExercisesRequest, GetCustomExercisesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/exercises/custom");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Get custom exercises";
            s.Description = "Returns a paginated list of custom exercises created by the authenticated trainer.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(GetCustomExercisesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var trainerId = scope.UserId;
        var filter = Builders<Exercise>.Filter.Eq(e => e.TrainerId, trainerId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true);

        var totalCount = await mongo.Exercises.CountDocumentsAsync(filter, cancellationToken: ct);

        var findOptions = new FindOptions<Exercise>
        {
            Sort = Builders<Exercise>.Sort.Descending(e => e.DateCreated),
            Skip = (req.Page - 1) * req.PageSize,
            Limit = req.PageSize
        };

        using var cursor = await mongo.Exercises.FindAsync(filter, findOptions, ct);
        var exercises = await cursor.ToListAsync(ct);

        var tagsByExercise = await TrainingTagLookup.GetTagsByExerciseIdAsync(
            mongo, scope.UserId, exercises.Select(e => e.ExternalId).ToList(), ct);

        await Send.OkAsync(new GetCustomExercisesResponse
        {
            Exercises = exercises
                .Select(e => ExerciseSummary.FromDocument(e, scope, tags: tagsByExercise.GetValueOrDefault(e.ExternalId)))
                .ToList(),
            TotalCount = totalCount,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }
}
