import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Link as LinkIcon, Pencil, Trash2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MAX_IMAGE_SIZE_BYTES } from '@/components/library/pictureUpload';
import {
  EMPTY_MEDIA,
  IMAGE_CONTENT_TYPES,
  MEDIA_PICKER_ACCEPT,
  VIDEO_CONTENT_TYPES,
  isVideoFile,
  isYoutubeUrl,
  type MediaValue,
} from '@/components/training/exercises/ExerciseDrawerModel';
import { showError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';

interface Props {
  value: MediaValue;
  onChange: (value: MediaValue) => void;
  /** Called after a picked file was refused, so the parent can outline the field. */
  onFileRejected?: () => void;
  invalid?: boolean;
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

function formatDuration(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

interface PreviewProps {
  videoSrc: string | null;
  imageSrc: string | null;
  posterSrc: string | null;
  youtubeUrl: string | null;
  caption: string | null;
  alt: string;
}

/** The picture, the video or the YouTube tile. A caption gets the duration when the browser reads it. */
function MediaPreview({ videoSrc, imageSrc, posterSrc, youtubeUrl, caption, alt }: PreviewProps) {
  const [duration, setDuration] = useState<number | null>(null);

  return (
    <>
      {videoSrc ? (
        <video
          src={videoSrc}
          poster={posterSrc ?? undefined}
          preload="metadata"
          controls
          className="size-full object-cover"
          onLoadedMetadata={(event) => {
            const seconds = event.currentTarget.duration;
            setDuration(Number.isFinite(seconds) ? seconds : null);
          }}
        />
      ) : imageSrc ? (
        <img src={imageSrc} alt={alt} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center gap-2 px-4 text-body text-muted-foreground">
          <Video className="size-5 shrink-0" aria-hidden="true" />
          <span className="truncate">{youtubeUrl}</span>
        </div>
      )}
      {caption && (
        <span className="pointer-events-none absolute bottom-2 left-2 max-w-[70%] truncate rounded-full bg-surface px-2.5 py-1 text-meta font-semibold text-ink shadow-popover">
          {duration === null ? caption : `${caption} · ${formatDuration(duration)}`}
        </span>
      )}
    </>
  );
}

/**
 * The single "Video & picture" slot: an uploaded video, an uploaded picture or a YouTube link. Picking or
 * pasting one clears the others, and nothing is sent until the exercise is saved.
 */
export default function ExerciseMediaField({ value, onChange, onFileRejected, invalid = false, readOnly = false }: Props) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileUrl = useObjectUrl(value.file);

  const youtube = value.youtubeUrl.trim();
  const hasYoutube = isYoutubeUrl(youtube);
  const hasMedia = value.file !== null || value.blobVideoUrl !== null || value.thumbnailUrl !== null || hasYoutube;

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file again after a refusal fires onChange again.
    event.target.value = '';
    if (!file) {
      return;
    }
    const isVideo = VIDEO_CONTENT_TYPES.includes(file.type);
    const isImage = IMAGE_CONTENT_TYPES.includes(file.type);
    if (!isVideo && !isImage) {
      showError('apiErrors.INVALID_EXERCISE_UPLOAD_CONTENT_TYPE');
      onFileRejected?.();
      return;
    }
    if (isImage && file.size > MAX_IMAGE_SIZE_BYTES) {
      showError('apiErrors.IMAGE_TOO_LARGE');
      onFileRejected?.();
      return;
    }
    onChange({ youtubeUrl: '', blobVideoUrl: null, thumbnailUrl: null, file });
  }

  function pickFile() {
    fileInputRef.current?.click();
  }

  const slotClass = cn('relative h-28 w-full overflow-hidden rounded-xl bg-muted', invalid && 'ring-2 ring-error');

  return (
    <div className="flex flex-col gap-3">
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept={MEDIA_PICKER_ACCEPT}
          aria-label={t('exercisesPage.drawer.media.fileInput')}
          className="sr-only"
          tabIndex={-1}
          onChange={handleFile}
        />
      )}

      {hasMedia ? (
        <div className={slotClass} data-invalid={invalid ? 'true' : undefined}>
          {value.file ? (
            <MediaPreview
              key={fileUrl ?? 'pending'}
              videoSrc={isVideoFile(value.file) ? fileUrl : null}
              imageSrc={isVideoFile(value.file) ? null : fileUrl}
              posterSrc={null}
              youtubeUrl={null}
              caption={value.file.name}
              alt={t('exercisesPage.drawer.media.previewAlt')}
            />
          ) : (
            <MediaPreview
              videoSrc={value.blobVideoUrl}
              imageSrc={value.thumbnailUrl}
              posterSrc={value.blobVideoUrl ? value.thumbnailUrl : null}
              youtubeUrl={hasYoutube ? youtube : null}
              caption={null}
              alt={t('exercisesPage.drawer.media.previewAlt')}
            />
          )}
          {!readOnly && (
            <div className="absolute top-2 right-2 flex gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-8.5 rounded-lg bg-surface text-ink shadow-popover"
                aria-label={t('exercisesPage.drawer.media.replace')}
                title={t('exercisesPage.drawer.media.replace')}
                onClick={pickFile}
              >
                <Pencil aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-8.5 rounded-lg bg-surface text-error shadow-popover"
                aria-label={t('exercisesPage.drawer.media.remove')}
                title={t('exercisesPage.drawer.media.remove')}
                onClick={() => onChange(EMPTY_MEDIA)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted text-center',
            invalid && 'border-error',
          )}
          data-invalid={invalid ? 'true' : undefined}
        >
          {!readOnly && (
            <Button type="button" size="lg" className="font-semibold" onClick={pickFile}>
              <ImagePlus aria-hidden="true" />
              {t('exercisesPage.drawer.media.upload')}
            </Button>
          )}
          <p className="text-meta text-muted-foreground">
            {readOnly ? t('exercisesPage.drawer.media.none') : t('exercisesPage.drawer.media.hint')}
          </p>
        </div>
      )}

      <div className="relative">
        <LinkIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="url"
          value={value.youtubeUrl}
          disabled={readOnly}
          aria-label={t('exercisesPage.drawer.media.youtubeLabel')}
          aria-invalid={invalid}
          placeholder={t('exercisesPage.drawer.media.youtubePlaceholder')}
          className="h-10 pl-9 text-copy"
          onChange={(event) => {
            const next = event.target.value;
            // Typing a link replaces whatever else the slot held.
            onChange(
              next.trim() === ''
                ? { ...value, youtubeUrl: '' }
                : { youtubeUrl: next, blobVideoUrl: null, thumbnailUrl: null, file: null },
            );
          }}
        />
      </div>
    </div>
  );
}
