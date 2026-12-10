import { describe, expect, it } from 'vitest';
import { extractYouTubeVideoId, youtubeEmbedUrl } from '@/lib/youtube';

describe('youtubeEmbedUrl', () => {
  it('builds a privacy-enhanced embed URL on the fixed host', () => {
    const id = extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ');
    expect(id).not.toBeNull();
    expect(youtubeEmbedUrl(id as string)).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });
});
