using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Questionnaires.Shared;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace FormUp.Application.Features.Questionnaires.GetClientResponseById;

/// <summary>
/// Returns a specific submitted questionnaire response by its public ID.
/// Used by the mobile nutrition plan detail to show the linked questionnaire.
/// </summary>
public class GetClientResponseByIdEndpoint(IApplicationDbContext db)
    : EndpointWithoutRequest<GetClientResponseByIdResponse>
{
    public override void Configure()
    {
        Get("/client/questionnaire/response/{responseId}");
        Roles(AppRoles.Client);
        Summary(s =>
        {
            s.Summary = "Get a specific submitted questionnaire response";
            s.Description = "Returns a submitted questionnaire response by its public ID, including all answers.";
            s.Response<GetClientResponseByIdResponse>(StatusCodes.Status200OK, "Submitted response with answers");
            s.Response(StatusCodes.Status404NotFound, "Response not found, not submitted, or not the caller's");
        });
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null) { await Send.UnauthorizedAsync(ct); return; }
        var userGuid = Guid.Parse(userId);
        var responseId = Route<Guid>("responseId");

        var response = await db.QuestionnaireResponses
            .AsNoTracking()
            .Include(r => r.Answers).ThenInclude(a => a.Question)
            .Include(r => r.Questionnaire)
            .Where(r => r.PublicId == responseId
                     && r.ClientId == userGuid
                     && r.Status == QuestionnaireResponseStatus.Submitted)
            .FirstOrDefaultAsync(ct);

        if (response is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        await Send.OkAsync(new GetClientResponseByIdResponse
        {
            QuestionnaireTitle = response.Questionnaire.Title,
            SubmittedAt = response.SubmittedAt,
            Answers = response.Answers
                .OrderBy(a => a.Question.OrderIndex)
                .Where(a => a.Question.Type != QuestionTypes.Section)
                .Select(a => new GetClientResponseByIdAnswer
                {
                    Label = a.Question.Label,
                    Type = a.Question.Type,
                    ValueText = a.ValueText,
                    ValueNumber = a.ValueNumber,
                    ValueJson = a.ValueJson,
                    Config = a.Question.Config,
                }).ToList(),
        }, ct);
    }
}
