namespace FormUp.Application.Features.Questionnaires.GetClientResponseById;

/// <summary>
/// One submitted questionnaire response with its answers.
/// </summary>
public class GetClientResponseByIdResponse
{
    /// <summary>Title of the questionnaire that was answered.</summary>
    public string QuestionnaireTitle { get; set; } = string.Empty;

    /// <summary>When the response was submitted (UTC).</summary>
    public DateTime? SubmittedAt { get; set; }

    /// <summary>Answers in question order, section headings left out.</summary>
    public List<GetClientResponseByIdAnswer> Answers { get; set; } = [];
}

/// <summary>
/// One answer of a submitted questionnaire response.
/// </summary>
public class GetClientResponseByIdAnswer
{
    /// <summary>Question label.</summary>
    public string Label { get; set; } = string.Empty;

    /// <summary>Question type.</summary>
    public string Type { get; set; } = string.Empty;

    /// <summary>Text answer.</summary>
    public string? ValueText { get; set; }

    /// <summary>Numeric answer.</summary>
    public decimal? ValueNumber { get; set; }

    /// <summary>Structured answer as a JSON string.</summary>
    public string? ValueJson { get; set; }

    /// <summary>Question configuration as a JSON string.</summary>
    public string? Config { get; set; }
}
