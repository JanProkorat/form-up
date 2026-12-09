using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace FormUp.Application.Features.Professionals.SearchProfessionals;

/// <summary>
/// Searches for professionals (trainers/nutritionists) visible in the marketplace.
/// </summary>
/// <param name="db">Database context.</param>
/// <param name="userManager">ASP.NET Identity user manager.</param>
/// <param name="entitlementService">Resolves subscription entitlements.</param>
/// <param name="presence">Tracks live SignalR connections; a coach is online while connected.</param>
public class SearchProfessionalsEndpoint(
    IApplicationDbContext db,
    UserManager<ApplicationUser> userManager,
    EntitlementService entitlementService,
    PresenceTracker presence)
    : Endpoint<SearchProfessionalsRequest, SearchProfessionalsResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/professionals/search");
        Roles(AppRoles.Client);
        Summary(s =>
        {
            s.Summary = "Search professionals";
            s.Description = "Returns a paginated list of professionals visible in the marketplace, including those not accepting new clients. A professional is online while they have a live connection to the app. Optionally filtered by online status and by whether they accept new clients.";
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SearchProfessionalsRequest req, CancellationToken ct)
    {
        // Clamp page size
        if (req.PageSize is < 1 or > 50) req.PageSize = 20;
        if (req.Page < 1) req.Page = 1;

        var query = db.ProfessionalProfiles
            .Include(p => p.User)
            .Where(p => p.ShowInSearch)
            .AsQueryable();

        // Filter by city (case-insensitive contains)
        if (!string.IsNullOrWhiteSpace(req.City))
        {
            var city = req.City.Trim();
            query = query.Where(p => p.City != null && p.City.ToLower().Contains(city.ToLower()));
        }

        // Filter by specialization (JSON contains)
        if (!string.IsNullOrWhiteSpace(req.Specialization))
        {
            var spec = req.Specialization.Trim();
            query = query.Where(p => p.Specializations != null && p.Specializations.ToLower().Contains(spec.ToLower()));
        }

        // Filter by name search (case-insensitive contains on first or last name)
        if (!string.IsNullOrWhiteSpace(req.Search))
        {
            var search = req.Search.Trim().ToLower();
            query = query.Where(p =>
                p.User.FirstName.ToLower().Contains(search) ||
                p.User.LastName.ToLower().Contains(search));
        }

        // Filter by accepting-new-clients flag so total count and paging stay correct
        if (req.AcceptNewClients.HasValue)
        {
            query = query.Where(p => p.AcceptNewClients == req.AcceptNewClients.Value);
        }

        // Materialize the filtered profiles (professional count is expected to be small)
        var profiles = await query
            .OrderBy(p => p.User.LastName)
            .ThenBy(p => p.User.FirstName)
            .ToListAsync(ct);

        // One batched lookup for every profile's derived price, never one query per profile
        var fromPrices = await CoachPackagePricing.LoadFromPricesAsync(
            db, entitlementService, profiles.Select(p => p.Id).ToList(), ct);

        // Resolve roles in memory (Identity tables are not easily joinable in LINQ)
        var items = new List<ProfessionalSummaryDto>();

        foreach (var profile in profiles)
        {
            var allRoles = await userManager.GetRolesAsync(profile.User);
            var professionalRoles = CoachRoleStatus.ActiveRoles(allRoles, profile).ToList();

            // A coach with no active coach role is not discoverable.
            if (professionalRoles.Count == 0)
            {
                continue;
            }

            // Filter by role if requested
            if (!string.IsNullOrWhiteSpace(req.Role) &&
                !professionalRoles.Any(r => r.Equals(req.Role.Trim(), StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }

            // Online is derived from live presence, so the filter runs here rather than in SQL.
            var isOnline = presence.IsOnline(profile.UserId);

            if (req.Online.HasValue && req.Online.Value != isOnline)
            {
                continue;
            }

            FromPrice? fromPrice = fromPrices.TryGetValue(profile.Id, out var found) ? found : null;

            items.Add(new ProfessionalSummaryDto
            {
                PublicId = profile.PublicId,
                FirstName = profile.User.FirstName,
                LastName = profile.User.LastName,
                Bio = profile.Bio,
                Specializations = ParseJsonArray(profile.Specializations),
                City = profile.City,
                FromMonthlyPrice = fromPrice?.Amount,
                FromMonthlyPriceCurrency = fromPrice?.Currency,
                FromPriceBilling = fromPrice?.Billing,
                FromPriceIntervalWeeks = fromPrice?.IntervalWeeks,
                CollaborationType = profile.CollaborationType,
                Languages = ParseJsonArray(profile.Languages),
                Roles = professionalRoles,
                Online = isOnline,
                AcceptNewClients = profile.AcceptNewClients,
                // Fall back to the underlying user's avatar when the
                // professional-profile-specific one hasn't been set. Most
                // trainers only upload one photo (their personal profile
                // photo) — the discover page should surface it regardless.
                AvatarBlobUrl = profile.AvatarBlobUrl ?? profile.User.AvatarBlobUrl
            });
        }

        var totalCount = items.Count;
        var paged = items
            .Skip((req.Page - 1) * req.PageSize)
            .Take(req.PageSize)
            .ToList();

        await Send.OkAsync(new SearchProfessionalsResponse
        {
            Items = paged,
            TotalCount = totalCount,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }

    private static List<string> ParseJsonArray(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];

        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }
}
