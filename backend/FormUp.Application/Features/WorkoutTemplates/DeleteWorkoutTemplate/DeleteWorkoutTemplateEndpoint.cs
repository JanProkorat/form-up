using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;

/// <summary>
/// Deletes a workout template owned by the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="sessionUnlinker">Resolves the owner's sessions that link the workout and unlinks other coaches' ones.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class DeleteWorkoutTemplateEndpoint(IMongoContext mongo, ISessionWorkoutUnlinker sessionUnlinker)
    : Endpoint<DeleteWorkoutTemplateRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/training/workout-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Delete workout template";
            s.Description = "Permanently deletes a workout template the caller owns. Takes the expected version as the version query parameter. Another trainer's private template returns 404, identical to a genuinely missing template; another trainer's public template returns 403. If the caller's own sessions link the workout, publicSessionResolution is required: MakeSessionsPrivate keeps the blocks unlinked (Public sessions become Private), RemoveFromSessions drops the blocks. Other coaches' blocks copied from it are unlinked and their Public sessions become Private.";
            s.Response(StatusCodes.Status204NoContent, "Workout template deleted");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Missing or invalid version, or an invalid publicSessionResolution");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Workout template not found, or another trainer's private template");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Version conflict (WORKOUT_TEMPLATE_VERSION_CONFLICT), a session changed while it was being resolved (SESSION_TEMPLATE_VERSION_CONFLICT), or the caller's sessions link the workout and no publicSessionResolution was sent (WORKOUT_USED_IN_SESSIONS, with the sessions and the offered resolutions)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteWorkoutTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var template = await WorkoutTemplateAccess.FindByExternalIdAsync(mongo, req.TemplateId, ct);

        if (template is null)
        {
            await this.SendLibraryNotFoundAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // The denial runs before the version comparison so a non-owner learns nothing from the 409.
        if (await this.TryDenyWriteAsync(
                trainerId, template.OwnerTrainerId, template.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        if (template.Version != req.Version)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // Resolved before the delete so the caller's sessions never link a deleted workout; a resend
        // after a lost delete finds them already resolved.
        if (!await TryResolveOwnSessionsAsync(req, template, trainerId, ct))
        {
            return;
        }

        var deleted = await mongo.WorkoutTemplates.DeleteOneAsync(
            Builders<WorkoutTemplate>.Filter.Eq(t => t.ExternalId, req.TemplateId)
            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Version, req.Version),
            cancellationToken: ct);

        if (deleted.DeletedCount == 0)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // Tag assignments of every trainer who tagged this workout are now dangling.
        await mongo.WorkoutTagAssignments.DeleteManyAsync(
            a => a.WorkoutExternalId == req.TemplateId, ct);

        await sessionUnlinker.UnlinkOtherCoachesSessionsAsync(
            [new WithdrawnWorkout(template.ExternalId, template.Name)], trainerId, WorkoutWithdrawal.Deleted, ct);

        await Send.NoContentAsync(ct);
    }

    // Own sessions (Public or Private) linking the workout: without a resolution the delete is refused
    // with the list and the choices; with one it is applied here. Returns false once a response was written.
    private async Task<bool> TryResolveOwnSessionsAsync(
        DeleteWorkoutTemplateRequest req, WorkoutTemplate template, Guid trainerId, CancellationToken ct)
    {
        var sessions = await sessionUnlinker.FindOwnSessionsAsync(template.ExternalId, trainerId, publicOnly: false, ct);

        if (sessions.Count == 0)
        {
            return true;
        }

        if (req.PublicSessionResolution is null)
        {
            await this.SendProblemAsync(
                409,
                ErrorCodes.WorkoutUsedInSessions,
                "The workout is linked by your sessions. Choose what happens to them to delete it.",
                ct,
                new Dictionary<string, object?>
                {
                    ["sessions"] = sessions.Select(s => new { sessionId = s.SessionId, name = s.Name, isPublic = s.IsPublic }).ToList(),
                    ["resolutions"] = Enum.GetNames<PublicSessionResolution>()
                });

            return false;
        }

        if (await sessionUnlinker.ResolveOwnSessionsAsync(
                sessions.Select(s => s.SessionId).ToList(),
                new WithdrawnWorkout(template.ExternalId, template.Name),
                trainerId,
                req.PublicSessionResolution.Value,
                WorkoutWithdrawal.Deleted,
                ct))
        {
            return true;
        }

        await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
            "One of your sessions was modified by another request. Try again.", ct);
        return false;
    }
}
