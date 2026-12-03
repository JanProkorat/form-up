using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.EntityFrameworkCore;
using MongoDB.Driver;

namespace FormUp.Application.Features.Trainers.GetCoachOverview;

/// <summary>
/// Returns the coach overview summary: overdue payments, unseen form answers and offline-sync conflicts across the
/// caller's live clients, plus the setup checklist. Each row costs one query after the client roster is loaded once.
/// </summary>
/// <param name="db">Relational data source.</param>
/// <param name="mongo">Document data source.</param>
/// <param name="linkAuthorizationService">Lists the clients the caller has a live link to.</param>
/// <param name="coachDiscipline">Narrows link flags to the disciplines the caller still holds a role for.</param>
/// <param name="entitlementService">Tells whether the caller's plan includes payments.</param>
/// <param name="timeProvider">Clock.</param>
internal sealed class GetCoachOverviewEndpoint(
    IApplicationDbContext db,
    IMongoContext mongo,
    IClientLinkAuthorizationService linkAuthorizationService,
    ICoachDisciplineAccess coachDiscipline,
    EntitlementService entitlementService,
    TimeProvider timeProvider)
    : EndpointWithoutRequest<GetCoachOverviewResponse>
{
    private const int ListedClients = 3;

    /// <inheritdoc />
    public override void Configure()
    {
        Get("/trainer/overview");
        Roles(AppRoles.Trainer, AppRoles.Nutritionist);
        Summary(s =>
        {
            s.Summary = "Get the coach overview summary";
            s.Description = "Returns the count, client count and up to three longest-waiting clients for overdue payments " +
                            "(null when the plan has no payments), unseen onboarding and questionnaire answers, and " +
                            "unreviewed offline-sync conflicts, plus the setup checklist.";
            s.Response<GetCoachOverviewResponse>(StatusCodes.Status200OK, "The overview summary");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status404NotFound, "Caller has no professional profile");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var coachUserId = Guid.Parse(userId);
        var profile = await db.ProfessionalProfiles
            .AsNoTracking()
            .Where(candidate => candidate.UserId == coachUserId)
            .Select(candidate => new
            {
                candidate.Id,
                candidate.AvatarBlobUrl,
                candidate.Bio,
                candidate.Specializations,
            })
            .FirstOrDefaultAsync(ct);

        if (profile is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var accessible = await linkAuthorizationService.GetAccessibleClientsAsync(coachUserId, ct);
        var clientUserIds = accessible.Select(row => row.ClientUserId).Distinct().ToList();
        var clients = await db.ClientProfiles
            .AsNoTracking()
            .Where(client => clientUserIds.Contains(client.UserId))
            .Select(client => new OverviewClient(
                client.Id,
                client.PublicId,
                client.UserId,
                (client.User.FirstName + " " + client.User.LastName).Trim()))
            .ToListAsync(ct);

        var entitlements = await entitlementService.GetEntitlementsAsync(profile.Id, ct);
        var settings = await db.CoachPaymentSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(candidate => candidate.ProfessionalProfileId == profile.Id, ct);

        var response = new GetCoachOverviewResponse
        {
            OverduePayments = entitlements.CanUsePayments
                ? await LoadOverduePaymentsAsync(profile.Id, clients, ct)
                : null,
            UnseenFormAnswers = await LoadUnseenFormAnswersAsync(profile.Id, coachUserId, clients, ct),
            OfflineSyncConflicts = await LoadOfflineSyncConflictsAsync(coachUserId, accessible, clients, ct),
            Checklist = new CoachOverviewChecklist
            {
                ProfileComplete = !string.IsNullOrWhiteSpace(profile.AvatarBlobUrl)
                                  && !string.IsNullOrWhiteSpace(profile.Bio)
                                  && !string.IsNullOrWhiteSpace(profile.Specializations),
                BankAccountSet = ClientPaymentRequester.HasBankAccount(settings),
                HasPackage = await db.CoachPackages
                    .AsNoTracking()
                    .AnyAsync(package => package.ProfessionalProfileId == profile.Id && package.ArchivedAt == null, ct),
                HasAnyClient = await db.ClientProfessionalLinks
                    .AsNoTracking()
                    .AnyAsync(link => link.ProfessionalProfileId == profile.Id, ct),
            },
        };

        await Send.OkAsync(response, ct);
    }

    private async Task<CoachOverviewPaymentRow> LoadOverduePaymentsAsync(
        long professionalProfileId, List<OverviewClient> clients, CancellationToken ct)
    {
        var today = ClientPaymentSchedule.Today(timeProvider.GetUtcNow().UtcDateTime);
        var clientProfileIds = clients.Select(client => client.ProfileId).ToList();

        var requested = await db.ClientPayments
            .AsNoTracking()
            .Include(payment => payment.ClientPaymentAssignment)
            .Where(payment => payment.ProfessionalProfileId == professionalProfileId
                              && payment.Status == ClientPaymentStatus.Requested
                              && payment.DueDate < today
                              && clientProfileIds.Contains(payment.ClientPaymentAssignment.ClientProfileId))
            .ToListAsync(ct);

        var terms = await ClientPaymentQueries.LoadTermsByAssignmentAsync(
            db, requested.Select(payment => payment.ClientPaymentAssignmentId).Distinct().ToList(), ct);

        var overdue = requested
            .Where(payment =>
            {
                var assignmentTerms = terms.GetValueOrDefault(payment.ClientPaymentAssignmentId) ?? [];

                return ClientPaymentQueries.HasCurrentCollaboration(assignmentTerms)
                       && !ClientPaymentQueries.IsEarlierCollaboration(payment, assignmentTerms);
            })
            .OrderBy(payment => payment.DueDate)
            .ThenBy(payment => payment.Id)
            .ToList();

        var clientsByProfileId = clients.ToDictionary(client => client.ProfileId);
        var perClient = overdue
            .GroupBy(payment => payment.ClientPaymentAssignment.ClientProfileId)
            .Select(group => (Client: clientsByProfileId[group.Key], Oldest: group.First()))
            .ToList();

        return new CoachOverviewPaymentRow
        {
            Count = overdue.Count,
            ClientCount = perClient.Count,
            Items = perClient
                .OrderBy(row => row.Oldest.DueDate)
                .ThenBy(row => row.Client.Name)
                .Take(ListedClients)
                .Select(row => new CoachOverviewPaymentItem
                {
                    ClientId = row.Client.PublicId,
                    Name = row.Client.Name,
                    Amount = row.Oldest.Amount ?? 0m,
                    Currency = row.Oldest.Currency,
                    DueDate = row.Oldest.DueDate,
                })
                .ToList(),
        };
    }

    private async Task<CoachOverviewClientRow> LoadUnseenFormAnswersAsync(
        long professionalProfileId, Guid coachUserId, List<OverviewClient> clients, CancellationToken ct)
    {
        var clientUserIds = clients.Select(client => client.UserId).ToList();

        // The collaboration began when the live link was created or last reactivated.
        var activatedAtByClient = (await db.ClientProfessionalLinks
                .AsNoTracking()
                .Where(link => link.ProfessionalProfileId == professionalProfileId
                               && link.ConnectionState != ConnectionState.Ended)
                .Select(link => new { link.ClientProfile.UserId, link.ActivatedAtUtc })
                .ToListAsync(ct))
            .GroupBy(link => link.UserId)
            .ToDictionary(group => group.Key, group => group.Max(link => link.ActivatedAtUtc));

        var unseen = (await db.QuestionnaireResponses
                .AsNoTracking()
                .Where(response => response.ProfessionalId == coachUserId
                                   && response.Status == QuestionnaireResponseStatus.Submitted
                                   && response.ReviewedByCoachAtUtc == null
                                   && (response.Kind == QuestionnaireResponseKind.Onboarding
                                       || response.Kind == QuestionnaireResponseKind.Questionnaire)
                                   && clientUserIds.Contains(response.ClientId))
                .Select(response => new { response.ClientId, response.SubmittedAt, response.DateCreated })
                .ToListAsync(ct))
            .Where(response => CollaborationWindow.IsCurrent(
                activatedAtByClient.GetValueOrDefault(response.ClientId),
                QuestionnaireResponseStatus.Submitted,
                response.SubmittedAt,
                response.DateCreated))
            .Select(response => (response.ClientId, WaitingSince: response.SubmittedAt ?? response.DateCreated))
            .ToList();

        return BuildClientRow(
            unseen.Count,
            unseen.GroupBy(row => row.ClientId).Select(group => (group.Key, group.Min(row => row.WaitingSince))),
            clients);
    }

    private async Task<CoachOverviewClientRow> LoadOfflineSyncConflictsAsync(
        Guid coachUserId,
        IReadOnlyList<(Guid ClientUserId, LinkCapabilities Capabilities)> accessible,
        List<OverviewClient> clients,
        CancellationToken ct)
    {
        // The effective flags depend only on the link flags, so resolve each distinct combination once.
        var effectiveByCapabilities = new Dictionary<LinkCapabilities, bool>();

        foreach (var capabilities in accessible.Select(row => row.Capabilities).Distinct())
        {
            effectiveByCapabilities[capabilities] =
                (await coachDiscipline.GetEffectiveAsync(coachUserId, capabilities, ct)).CanViewNutritionPlans;
        }

        var nutritionClientUserIds = accessible
            .Where(row => effectiveByCapabilities[row.Capabilities])
            .Select(row => row.ClientUserId)
            .Distinct()
            .ToList();

        // Eq(..., null) also matches legacy documents that have no reviewedAt field at all.
        var filter = Builders<OfflineSyncConflict>.Filter.Eq(conflict => conflict.PlanAuthorId, coachUserId)
                     & Builders<OfflineSyncConflict>.Filter.In(conflict => conflict.ClientId, nutritionClientUserIds)
                     & Builders<OfflineSyncConflict>.Filter.Eq(conflict => conflict.ReviewedAt, null);

        var conflicts = await mongo.OfflineSyncConflicts
            .Find(filter)
            .Project(conflict => new { conflict.ClientId, conflict.DateCreated })
            .ToListAsync(ct);

        return BuildClientRow(
            conflicts.Count,
            conflicts.GroupBy(row => row.ClientId).Select(group => (group.Key, group.Min(row => row.DateCreated))),
            clients);
    }

    private static CoachOverviewClientRow BuildClientRow(
        int count, IEnumerable<(Guid ClientUserId, DateTime WaitingSince)> perClient, List<OverviewClient> clients)
    {
        var clientsByUserId = clients.ToDictionary(client => client.UserId);
        var rows = perClient
            .Select(row => (Client: clientsByUserId[row.ClientUserId], row.WaitingSince))
            .ToList();

        return new CoachOverviewClientRow
        {
            Count = count,
            ClientCount = rows.Count,
            Items = rows
                .OrderBy(row => row.WaitingSince)
                .ThenBy(row => row.Client.Name)
                .Take(ListedClients)
                .Select(row => new CoachOverviewClientItem { ClientId = row.Client.PublicId, Name = row.Client.Name })
                .ToList(),
        };
    }

    /// <summary>
    /// A live client of the caller: internal profile id, public id, user id and display name.
    /// </summary>
    private sealed record OverviewClient(long ProfileId, Guid PublicId, Guid UserId, string Name);
}
