using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Services;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.GenerateUploadUrl;

/// <summary>
/// Generates a pre-signed URL for uploading an exercise video directly to blob storage.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="blobStorage">Blob storage service.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class GenerateUploadUrlEndpoint(
    IMongoContext mongo,
    IBlobStorageService blobStorage) : Endpoint<GenerateUploadUrlRequest, GenerateUploadUrlResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/exercises/{ExerciseId}/upload-url");
        Roles(AppRoles.Trainer, AppRoles.Admin);
        Summary(s =>
        {
            s.Summary = "Generate exercise media upload URL";
            s.Description = "Generates a pre-signed URL for direct video or picture upload to blob storage, with a fresh key per call. " +
                            "Saves nothing on the exercise; send the returned blobUrl with an exercise update. Only the exercise owner can upload.";
            s.Response<GenerateUploadUrlResponse>(StatusCodes.Status200OK, "Upload URL and the blob URL the file will have");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest,
                "Unsupported content type, system exercise, or exercise not owned by the caller");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "Caller role may not upload exercise media");
            s.Response(StatusCodes.Status404NotFound, "Exercise not found, or not visible to the caller");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(GenerateUploadUrlRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var trainerId = scope.UserId;

        var filter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true);

        using var cursor = await mongo.Exercises.FindAsync(filter, cancellationToken: ct);
        var exercise = await cursor.FirstOrDefaultAsync(ct);

        if (exercise is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (scope.HidesExercise(exercise))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (!scope.SystemOnly && exercise.Visibility == ExerciseVisibility.System)
        {
            this.ThrowErrorWithCode(ErrorCodes.SystemExercise, "Cannot upload videos for system exercises.");
            return;
        }

        if (!scope.SystemOnly && exercise.TrainerId != trainerId)
        {
            this.ThrowErrorWithCode(ErrorCodes.ExerciseNotOwned, "You can only upload videos for your own exercises.");
            return;
        }

        // Nothing is saved on the exercise here: the client attaches the blob URL with an exercise update.
        var result = await blobStorage.GenerateUploadUrlAsync(
            ExerciseMedia.NewBlobKey(req.ExerciseId, req.ContentType),
            req.ContentType,
            TimeSpan.FromMinutes(15),
            ct);

        await Send.OkAsync(new GenerateUploadUrlResponse
        {
            UploadUrl = result.UploadUrl,
            BlobUrl = result.BlobUrl
        }, ct);
    }
}
