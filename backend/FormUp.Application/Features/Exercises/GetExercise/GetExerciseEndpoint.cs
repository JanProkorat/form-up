using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Services;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.GetExercise;

/// <summary>
/// Retrieves a single exercise by its external ID.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
public class GetExerciseEndpoint(IMongoContext mongo) : Endpoint<GetExerciseRequest, ExerciseDetail>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/exercises/{ExerciseId}");
        Summary(s =>
        {
            s.Summary = "Get exercise by ID";
            s.Description = "Returns a single exercise with full detail by its public identifier. " +
                            "Another coach's private exercise returns 404.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(GetExerciseRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var language = HttpContext.Request.Headers.AcceptLanguage.FirstOrDefault()?.Split(',').FirstOrDefault()?.Split('-').FirstOrDefault();

        var filter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true)
            & scope.ExerciseFilter();

        using var cursor = await mongo.Exercises.FindAsync(filter, cancellationToken: ct);
        var exercise = await cursor.FirstOrDefaultAsync(ct);

        if (exercise is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var tags = scope.SystemOnly
            ? []
            : (await TrainingTagLookup.GetTagsByExerciseIdAsync(mongo, scope.UserId, [exercise.ExternalId], ct))
                .GetValueOrDefault(exercise.ExternalId);

        await Send.OkAsync(ExerciseDetail.FromDocument(exercise, scope, language, tags), ct);
    }
}
