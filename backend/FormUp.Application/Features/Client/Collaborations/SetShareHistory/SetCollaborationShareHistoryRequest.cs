namespace FormUp.Application.Features.Client.Collaborations.SetShareHistory;

/// <summary>
/// Request for changing whether the client shares pre-link history with one professional.
/// </summary>
public class SetCollaborationShareHistoryRequest
{
    /// <summary>Route parameter: the collaboration's public id, matching <c>{PublicId}</c> in the route.</summary>
    public Guid PublicId { get; set; }

    /// <summary>True to let the professional see data from before the link; false to hide it. Required.</summary>
    public bool? ShareHistory { get; set; }
}
