namespace FormUp.Application.Features.Exercises.GenerateUploadUrl;

/// <summary>
/// Request model for generating a picture upload URL.
/// </summary>
public class GenerateUploadUrlRequest
{
    /// <summary>
    /// The public identifier of the exercise.
    /// </summary>
    public Guid ExerciseId { get; set; }

    /// <summary>
    /// Content type of the picture: image/jpeg, image/png or image/webp.
    /// </summary>
    public string ContentType { get; set; } = string.Empty;
}
