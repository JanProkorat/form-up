using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Professionals.SearchProfessionals;

public class SearchProfessionalsResponse
{
    public List<ProfessionalSummaryDto> Items { get; set; } = [];
    public int TotalCount { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
}

public class ProfessionalSummaryDto
{
    public Guid PublicId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? Bio { get; set; }
    public List<string> Specializations { get; set; } = [];
    public string? City { get; set; }
    public decimal? FromMonthlyPrice { get; set; }
    public PaymentCurrency? FromMonthlyPriceCurrency { get; set; }

    /// <summary>How the cheapest package behind the "from" price is billed; null when there is no price.</summary>
    public PackageBillingInterval? FromPriceBilling { get; set; }

    /// <summary>Weeks between payments of the cheapest package; set only when it is billed every N weeks.</summary>
    public int? FromPriceIntervalWeeks { get; set; }
    public string? CollaborationType { get; set; }
    public List<string> Languages { get; set; } = [];
    public List<string> Roles { get; set; } = [];
    /// <summary>True while the coach has a live connection to the app.</summary>
    public bool Online { get; set; }
    public bool AcceptNewClients { get; set; }
    public string? AvatarBlobUrl { get; set; }
}
