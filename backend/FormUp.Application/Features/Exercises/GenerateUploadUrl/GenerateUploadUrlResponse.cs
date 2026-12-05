namespace FormUp.Application.Features.Exercises.GenerateUploadUrl;

/// <summary>
/// Response model containing the pre-signed upload URL.
/// </summary>
public class GenerateUploadUrlResponse
{
    /// <summary>
    /// The pre-signed URL the client should PUT the file to.
    /// </summary>
    public string UploadUrl { get; set; } = string.Empty;

    /// <summary>
    /// The URL the file will have after upload; send it as VideoUrl or ThumbnailUrl on the exercise update.
    /// </summary>
    public string BlobUrl { get; set; } = string.Empty;
}
