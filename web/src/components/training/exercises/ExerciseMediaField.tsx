import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Link as LinkIcon, Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FILE_PICKER_ACCEPT, imageFileErrorKey } from '@/components/library/pictureUpload';
import {
  EMPTY_COVER,
  EMPTY_VIDEO,
  type CoverValue,
  type MediaSlot,
  type VideoValue,
} from '@/components/training/exercises/ExerciseDrawerModel';
import { showError } from '@/lib/api-errors';
import { extractYouTubeVideoId, youtubeEmbedUrl, youtubeThumbnailUrl } from '@/lib/youtube';
import { cn } from '@/lib/utils';

interface Props {
  video: VideoValue;
  cover: CoverValue;
  onVideoChange: (value: VideoValue) => void;
  onCoverChange: (value: CoverValue) => void;
  /** Called after a picked file was refused, so the parent can outline that area. */
  onFileRejected?: (slot: MediaSlot) => void;
  videoInvalid?: boolean;
  coverInvalid?: boolean;
  readOnly?: boolean;
}

/** Creates an object URL for a picked file and revokes it when the file changes or the field unmounts. */
function useObjectUrl(file: File | null): string | null {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    // Deferred so the effect body never sets state synchronously; the pair keeps a stale URL from another file out.
    queueMicrotask(() => setPreview({ file, url }));
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return file !== null && preview?.file === file ? preview.url : null;
}

interface AreaProps {
  label: string;
  filled: boolean;
  invalid: boolean;
  readOnly: boolean;
  removeLabel: string;
  noneLabel: string;
  hint: string;
  /** Without these the area has no upload button and no replace button (the video is a link only). */
  uploadLabel?: string;
  replaceLabel?: string;
  uploadIcon?: LucideIcon;
  /** 16:9 box (the video slot) instead of the fixed-height cover box. */
  wide?: boolean;
  onPick?: () => void;
  onRemove: () => void;
  children: ReactNode;
}

/** Thumbnail with a play button; a click swaps it for the embedded player (created only then). */
function VideoPreview({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      // UNVERIFIED: YouTube embeds need a Referer header — https://developers.google.com/youtube/player_parameters
      <iframe
        src={`${youtubeEmbedUrl(videoId)}?autoplay=1`}
        title={t('exercisesPage.drawer.media.video.playerTitle')}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="size-full border-0"
      />
    );
  }

  return (
    <>
      <img
        src={youtubeThumbnailUrl(videoId)}
        alt={t('exercisesPage.drawer.media.video.thumbnailAlt')}
        className="size-full object-cover"
      />
      <button
        type="button"
        aria-label={t('exercisesPage.drawer.media.video.play')}
        title={t('exercisesPage.drawer.media.video.play')}
        className="absolute top-1/2 left-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink shadow-popover hover:bg-muted"
        onClick={() => setPlaying(true)}
      >
        <Play className="size-5 fill-current" aria-hidden="true" />
      </button>
    </>
  );
}

/** One slot: the preview with remove (and replace) on it, or the dashed empty state with the hint or upload button. */
function MediaArea({
  label,
  filled,
  invalid,
  readOnly,
  removeLabel,
  noneLabel,
  hint,
  uploadLabel,
  replaceLabel,
  uploadIcon: UploadIcon,
  wide = false,
  onPick,
  onRemove,
  children,
}: AreaProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-body font-semibold text-foreground">{label}</span>
      {filled ? (
        <div
          className={cn(
            'relative w-full overflow-hidden rounded-xl bg-muted',
            wide ? 'aspect-video' : 'h-28',
            invalid && 'ring-2 ring-error',
          )}
          data-invalid={invalid ? 'true' : 'false'}
        >
          {children}
          {!readOnly && (
            <div className="absolute top-2 right-2 flex gap-1.5">
              {onPick && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-8.5 rounded-lg bg-surface text-ink shadow-popover hover:bg-muted hover:text-ink"
                  aria-label={replaceLabel}
                  title={replaceLabel}
                  onClick={onPick}
                >
                  <Pencil aria-hidden="true" />
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8.5 rounded-lg bg-surface text-error shadow-popover hover:bg-muted hover:text-error"
                aria-label={removeLabel}
                title={removeLabel}
                onClick={onRemove}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted px-4 text-center',
            wide ? 'aspect-video' : 'h-28',
            invalid && 'border-error',
          )}
          data-invalid={invalid ? 'true' : 'false'}
        >
          {!readOnly && onPick && UploadIcon && (
            <Button type="button" size="lg" className="font-semibold" onClick={onPick}>
              <UploadIcon aria-hidden="true" />
              {uploadLabel}
            </Button>
          )}
          <p className="text-meta text-muted-foreground">{readOnly ? noneLabel : hint}</p>
        </div>
      )}
    </div>
  );
}

/**
 * The "Media" tab body: a video area (a YouTube link, shown as its thumbnail) and a separate cover picture area.
 * Each is set and removed on its own, and nothing is sent until the exercise is saved.
 */
export default function ExerciseMediaField({
  video,
  cover,
  onVideoChange,
  onCoverChange,
  onFileRejected,
  videoInvalid = false,
  coverInvalid = false,
  readOnly = false,
}: Props) {
  const { t } = useTranslation();
  const coverInputRef = useRef<HTMLInputElement>(null);
  const coverFileUrl = useObjectUrl(cover.file);

  const youtube = video.youtubeUrl.trim();
  const videoId = extractYouTubeVideoId(youtube);
  const coverSrc = cover.file ? coverFileUrl : cover.url;
  const hasCover = cover.file !== null || cover.url !== null;

  // What the empty video card says: the link is unusable, an old upload was dropped, or nothing is set.
  const videoHint =
    youtube !== ''
      ? t('exercisesPage.drawer.media.video.invalid')
      : video.legacyUpload
        ? t('exercisesPage.drawer.media.video.legacyHint')
        : readOnly
          ? t('exercisesPage.drawer.media.video.none')
          : t('exercisesPage.drawer.media.video.hint');

  function handleCoverFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file again after a refusal fires onChange again.
    event.target.value = '';
    if (!file) {
      return;
    }
    const errorKey = imageFileErrorKey(file);
    if (errorKey) {
      showError(errorKey);
      onFileRejected?.('cover');
      return;
    }
    onCoverChange({ url: null, file });
  }

  return (
    <div className="flex flex-col gap-4">
      {!readOnly && (
        <input
          ref={coverInputRef}
          type="file"
          accept={FILE_PICKER_ACCEPT}
          aria-label={t('exercisesPage.drawer.media.cover.fileInput')}
          className="sr-only"
          tabIndex={-1}
          onChange={handleCoverFile}
        />
      )}

      <div className="flex flex-col gap-3">
        <MediaArea
          label={t('exercisesPage.drawer.media.video.label')}
          filled={videoId !== null}
          invalid={videoInvalid}
          readOnly={readOnly}
          removeLabel={t('exercisesPage.drawer.media.video.remove')}
          noneLabel={videoHint}
          hint={videoHint}
          wide
          onRemove={() => onVideoChange(EMPTY_VIDEO)}
        >
          {videoId !== null && <VideoPreview key={videoId} videoId={videoId} />}
        </MediaArea>

        {!(readOnly && youtube === '') && (
          <div className="relative">
            <LinkIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="url"
              value={video.youtubeUrl}
              disabled={readOnly}
              aria-label={t('exercisesPage.drawer.media.video.youtubeLabel')}
              aria-invalid={videoInvalid}
              placeholder={t('exercisesPage.drawer.media.video.youtubePlaceholder')}
              className="h-10 pl-9 text-copy"
              onChange={(event) => onVideoChange({ ...video, youtubeUrl: event.target.value })}
            />
          </div>
        )}
      </div>

      <MediaArea
        label={t('exercisesPage.drawer.media.cover.label')}
        filled={hasCover}
        invalid={coverInvalid}
        readOnly={readOnly}
        uploadLabel={t('exercisesPage.drawer.media.cover.upload')}
        replaceLabel={t('exercisesPage.drawer.media.cover.replace')}
        removeLabel={t('exercisesPage.drawer.media.cover.remove')}
        noneLabel={t('exercisesPage.drawer.media.cover.none')}
        hint={t('exercisesPage.drawer.media.cover.hint')}
        uploadIcon={ImagePlus}
        onPick={() => coverInputRef.current?.click()}
        onRemove={() => onCoverChange(EMPTY_COVER)}
      >
        {coverSrc && (
          <img
            src={coverSrc}
            alt={t('exercisesPage.drawer.media.cover.previewAlt')}
            className="size-full object-cover"
          />
        )}
      </MediaArea>
    </div>
  );
}
