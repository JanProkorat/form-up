using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace FormUp.Application.Features.Client.Collaborations.SetShareHistory;

/// <summary>
/// Lets a client choose whether one professional may see data from before their link was made.
/// </summary>
/// <param name="db">Relational context — owns the link being changed.</param>
/// <param name="audit">Audit logging service; the choice governs access to health data.</param>
public class SetCollaborationShareHistoryEndpoint(IApplicationDbContext db, IAuditService audit)
    : Endpoint<SetCollaborationShareHistoryRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/client/collaborations/{PublicId}/share-history");
        Roles(AppRoles.Client);
        Summary(s =>
        {
            s.Summary = "Set history sharing for a collaboration";
            s.Description = "Sets whether this professional can see the client's measurements, meal logs, workouts, records "
                + "and body photos from before the link was made. Takes effect immediately and can be changed at any time.";
            s.Response(StatusCodes.Status204NoContent, "The choice was saved");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "shareHistory is missing");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status404NotFound, "The collaboration does not exist, is not the caller's, or has ended");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SetCollaborationShareHistoryRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var userGuid = Guid.Parse(userId);

        var link = await db.ClientProfessionalLinks
            .FirstOrDefaultAsync(l => l.PublicId == req.PublicId
                                      && l.ClientProfile.UserId == userGuid
                                      && l.ConnectionState != ConnectionState.Ended, ct);

        if (link is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var previous = link.SharesHistory;
        link.SharesHistory = req.ShareHistory!.Value;
        await db.SaveChangesAsync(ct);

        await audit.LogAsync(
            userGuid,
            "Update",
            nameof(ClientProfessionalLink),
            link.PublicId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            oldValues: JsonSerializer.Serialize(new { sharesHistory = previous }),
            newValues: JsonSerializer.Serialize(new { sharesHistory = link.SharesHistory }),
            ct: ct);

        await Send.NoContentAsync(ct);
    }
}
