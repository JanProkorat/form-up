using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.SessionTemplates.Shared;

/// <summary>
/// One distinct block format of a session with its config, e.g. AMRAP with a 12 minute cap.
/// </summary>
public class SessionFormatSummaryDto
{
    /// <summary>The block format.</summary>
    public WorkoutFormat Format { get; set; }

    /// <summary>The format's config; null for Standard or when none is set.</summary>
    public WodConfig? FormatConfig { get; set; }
}
