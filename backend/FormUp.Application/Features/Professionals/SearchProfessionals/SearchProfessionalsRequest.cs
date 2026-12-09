namespace FormUp.Application.Features.Professionals.SearchProfessionals;

public class SearchProfessionalsRequest
{
    public string? City { get; set; }
    public string? Specialization { get; set; }
    public string? Role { get; set; }
    public string? Search { get; set; }

    /// <summary>When set, only professionals whose live online state (connected to the app) matches are returned.</summary>
    public bool? Online { get; set; }

    /// <summary>When set, only professionals whose accepting-new-clients flag matches are returned.</summary>
    public bool? AcceptNewClients { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}
