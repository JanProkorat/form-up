using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.EntityFrameworkCore;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// What part of a client's history one coach may read: everything when the client shares it, otherwise only
/// what was written at or after the pair was first linked. Data on the coach's own plans is always visible.
/// </summary>
/// <param name="SharesHistory">Whether the client shares pre-link history with this coach.</param>
/// <param name="LinkStartUtc">When the client and coach were first linked; never reset by a re-link.</param>
public sealed record ClientHistoryWindow(bool SharesHistory, DateTime LinkStartUtc)
{
    /// <summary>A window that shows nothing; used when no live link exists.</summary>
    public static readonly ClientHistoryWindow Closed = new(false, new DateTime(9999, 1, 1, 0, 0, 0, DateTimeKind.Utc));

    /// <summary>The earliest write time a non-own row may have, or null when there is no cutoff (history is shared).</summary>
    public DateTime? VisibleFromUtc => SharesHistory ? null : LinkStartUtc;

    /// <summary>Builds the window from a loaded link.</summary>
    /// <param name="link">The coach-client link.</param>
    public static ClientHistoryWindow FromLink(ClientProfessionalLink link) =>
        new(link.SharesHistory, link.FirstActivatedAtUtc ?? link.DateCreated);

    /// <summary>Loads the window of the coach's live link to a client; <see cref="Closed"/> when there is none.</summary>
    /// <param name="db">Database context.</param>
    /// <param name="coachUserId">The coach's ApplicationUser.Id.</param>
    /// <param name="clientProfileId">The client's ClientProfile.Id.</param>
    /// <param name="ct">Cancellation token.</param>
    public static async Task<ClientHistoryWindow> ResolveAsync(
        IApplicationDbContext db, Guid coachUserId, long clientProfileId, CancellationToken ct)
    {
        var professionalProfileId = await db.ProfessionalProfiles
            .AsNoTracking()
            .Where(profile => profile.UserId == coachUserId)
            .Select(profile => (long?)profile.Id)
            .FirstOrDefaultAsync(ct);

        if (professionalProfileId is null)
        {
            return Closed;
        }

        var link = await db.ClientProfessionalLinks
            .AsNoTracking()
            .Where(l => l.ClientProfileId == clientProfileId
                        && l.ProfessionalProfileId == professionalProfileId
                        && l.ConnectionState != ConnectionState.Ended)
            .FirstOrDefaultAsync(ct);

        return link is null ? Closed : FromLink(link);
    }

    /// <summary>Whether a row written at the given time is visible.</summary>
    /// <param name="writtenAtUtc">Server write time of the row.</param>
    public bool Includes(DateTime writtenAtUtc) => VisibleFromUtc is not { } from || writtenAtUtc >= from;

    /// <summary>Whether a row belonging to the given calendar day is visible (day granularity, for meal logs).</summary>
    /// <param name="dayUtc">The row's calendar day.</param>
    public bool IncludesDay(DateTime dayUtc) => VisibleFromUtc is not { } from || dayUtc.Date >= from.Date;

    /// <summary>Limits a body-measurement query to what the window shows, by server write time.</summary>
    /// <param name="measurements">Measurements of one client.</param>
    public IQueryable<BodyMeasurement> ApplyTo(IQueryable<BodyMeasurement> measurements) =>
        VisibleFromUtc is { } from ? measurements.Where(m => m.DateCreated >= from) : measurements;

    /// <summary>
    /// The photos of one client the coach may see. Not shared: photos the coach was made a viewer of at upload,
    /// written after the link. Shared: those plus every Body and FreeForm photo, including the ones from before the link.
    /// </summary>
    /// <param name="db">Database context.</param>
    /// <param name="coachUserId">The coach's ApplicationUser.Id.</param>
    /// <param name="clientProfileId">The client's ClientProfile.Id.</param>
    public IQueryable<PlanPhoto> VisiblePhotos(IApplicationDbContext db, Guid coachUserId, long clientProfileId)
    {
        var photos = db.PlanPhotos.AsNoTracking().Where(p => p.ClientProfileId == clientProfileId);

        if (SharesHistory)
        {
            return photos.Where(p => p.Category == PlanPhotoCategory.Body
                                     || p.Category == PlanPhotoCategory.FreeForm
                                     || db.PlanPhotoViewers.Any(v => v.PlanPhotoId == p.Id && v.ProfessionalUserId == coachUserId));
        }

        var linkStart = LinkStartUtc;

        return photos.Where(p => p.DateCreated >= linkStart
                                 && db.PlanPhotoViewers.Any(v => v.PlanPhotoId == p.Id && v.ProfessionalUserId == coachUserId));
    }

    /// <summary>
    /// External ids of the nutrition and training plans the coach authored for the client, whose logs stay visible
    /// whatever the sharing choice. Empty (and no query) when history is shared, since nothing is hidden then.
    /// </summary>
    /// <param name="mongo">MongoDB context.</param>
    /// <param name="coachUserId">The coach's ApplicationUser.Id.</param>
    /// <param name="clientUserId">The client's ApplicationUser.Id.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<IReadOnlyCollection<Guid>> LoadOwnPlanIdsAsync(
        IMongoContext mongo, Guid coachUserId, Guid clientUserId, CancellationToken ct)
    {
        if (SharesHistory)
        {
            return [];
        }

        var nutritionIds = await mongo.NutritionPlans
            .Find(plan => plan.ClientId == clientUserId && plan.NutritionistId == coachUserId)
            .Project(plan => plan.ExternalId)
            .ToListAsync(ct);

        var trainingIds = await mongo.TrainingPlans
            .Find(plan => plan.ClientId == clientUserId && plan.TrainerId == coachUserId)
            .Project(plan => plan.ExternalId)
            .ToListAsync(ct);

        return [.. nutritionIds, .. trainingIds];
    }

    /// <summary>A session-execution filter for the window: written after the cutoff, or on one of the coach's own plans.</summary>
    /// <param name="ownPlanIds">External ids of the coach's own training plans for the client.</param>
    public FilterDefinition<SessionExecution> SessionExecutionFilter(IReadOnlyCollection<Guid> ownPlanIds)
    {
        var builder = Builders<SessionExecution>.Filter;

        if (VisibleFromUtc is not { } from)
        {
            return builder.Empty;
        }

        var written = builder.Gte(execution => execution.DateCreated, from);

        return ownPlanIds.Count == 0
            ? written
            : builder.Or(written, builder.In(execution => execution.PlanId, ownPlanIds.Select(id => (Guid?)id)));
    }

    /// <summary>A meal-log filter for the window: logged on or after the cutoff day, or on one of the coach's own plans.</summary>
    /// <param name="ownPlanIds">External ids of the coach's own nutrition plans for the client.</param>
    public FilterDefinition<MealLog> MealLogFilter(IReadOnlyCollection<Guid> ownPlanIds)
    {
        var builder = Builders<MealLog>.Filter;

        if (VisibleFromUtc is not { } from)
        {
            return builder.Empty;
        }

        // A legacy row has no LogDate (the default value) and is dated by EatenAt instead.
        var firstDay = DateTime.SpecifyKind(from.Date, DateTimeKind.Utc);
        var written = builder.Or(
            builder.Gte(log => log.LogDate, firstDay),
            builder.And(
                builder.Lt(log => log.LogDate, new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc)),
                builder.Gte(log => log.EatenAt, firstDay)));

        return ownPlanIds.Count == 0
            ? written
            : builder.Or(written, builder.In(log => log.PlanId, ownPlanIds));
    }

    /// <summary>A personal-record filter for the window, by server write time. Records carry no plan reference.</summary>
    public FilterDefinition<PersonalRecord> PersonalRecordFilter() =>
        VisibleFromUtc is { } from
            ? Builders<PersonalRecord>.Filter.Gte(record => record.DateCreated, from)
            : Builders<PersonalRecord>.Filter.Empty;
}
