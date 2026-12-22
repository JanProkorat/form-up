namespace FormUp.Application.Domain.Enums;

/// <summary>
/// Describes the purpose/mode of a session lock.
/// </summary>
public enum LockType
{
    /// <summary>
    /// Left over from the removed coach unlock; kept so old documents deserialize, never honoured.
    /// </summary>
    Editing,

    /// <summary>
    /// The client has started an active workout for this session.
    /// </summary>
    Live
}
