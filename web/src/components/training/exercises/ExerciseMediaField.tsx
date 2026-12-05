import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Link as LinkIcon, Pencil, Trash2, Video, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FILE_PICKER_ACCEPT, imageFileErrorKey } from '@/components/library/pictureUpload';
import {
  EMPTY_COVER,
  EMPTY_VIDEO,
  VIDEO_CONTENT_TYPES,
  VIDEO_PICKER_ACCEPT,
  isYoutubeUrl,
  type CoverValue,
  type MediaSlot,
  type VideoValue,
} from '@/components/training/exercises/ExerciseDrawerModel';
import { showError } from '@/lib/api-errors';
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

function formatDuration(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

interface VideoPreviewProps {
  src: string | null;
  poster: string | null;
  youtubeUrl: string | null;
  caption: string | null;
}

/** The video player or the YouTube tile. A caption gets the duration when the browser reads it. */
function VideoPreview({ src, poster, youtubeUrl, caption }: VideoPreviewProps) {
  const [duration, setDuration] = useState<number | null>(null);

  return (
    <>
      {src ? (
        <video
          src={src}
          poster={poster ?? undefined}
          preload="metadata"
          controls
          className="size-full object-cover"
          onLoadedMetadata={(event) => {
            const seconds = event.currentTarget.duration;
            setDuration(Number.isFinite(seconds) ? seconds : null);
          }}
        />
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

interface AreaProps {
  label: string;
  filled: boolean;
  invalid: boolean;
  readOnly: boolean;
  uploadLabel: string;
  replaceLabel: string;
  removeLabel: string;
  noneLabel: string;
  hint: string;
  uploadIcon: LucideIcon;
  onPick: () => void;
  onRemove: () => void;
  children: ReactNode;
}

/** One slot: the preview with replace/remove on it, or the dashed empty state with the upload button. */
function MediaArea({
  label,
  filled,
  invalid,
  readOnly,
  uploadLabel,
  replaceLabel,
  removeLabel,
  noneLabel,
  hint,
  uploadIcon: UploadIcon,
  onPick,
  onRemove,
  children,
}: AreaProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-body font-semibold text-foreground">{label}</span>
      {filled ? (
        <div
          className={cn('relative h-28 w-full overflow-hidden rounded-xl bg-muted', invalid && 'ring-2 ring-error')}
          data-invalid={invalid ? 'true' : 'false'}
        >
          {children}
          {!readOnly && (
            <div className="absolute top-2 right-2 flex gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-8.5 rounded-lg bg-surface text-ink shadow-popover"
                aria-label={replaceLabel}
                title={replaceLabel}
                onClick={onPick}
              >
                <Pencil aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-8.5 rounded-lg bg-surface text-error shadow-popover"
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
            'flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted text-center',
            invalid && 'border-error',
          )}
          data-invalid={invalid ? 'true' : 'false'}
        >
          {!readOnly && (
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
 * The "Video & picture" section body: a video area (an uploaded video or a YouTube link) and a separate cover
 * picture area. Each is set, replaced and removed on its own, and nothing is sent until the exercise is saved.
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
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const videoFileUrl = useObjectUrl(video.file);
  const coverFileUrl = useObjectUrl(cover.file);

  const youtube = video.youtubeUrl.trim();
  const hasYoutube = isYoutubeUrl(youtube);
  const hasVideo = video.file !== null || video.blobUrl !== null || hasYoutube;
  const coverSrc = cover.file ? coverFileUrl : cover.url;
  const hasCover = cover.file !== null || cover.url !== null;

  function handleVideoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file again after a refusal fires onChange again.
    event.target.value = '';
    if (!file) {
      return;
    }
    if (!VIDEO_CONTENT_TYPES.includes(file.type)) {
      showError('exercisesPage.drawer.media.video.wrongType');
      onFileRejected?.('video');
      return;
    }
    onVideoChange({ youtubeUrl: '', blobUrl: null, file });
  }

  function handleCoverFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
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
        <>
          <input
            ref={videoInputRef}
            type="file"
            accept={VIDEO_PICKER_ACCEPT}
            aria-label={t('exercisesPage.drawer.media.video.fileInput')}
            className="sr-only"
            tabIndex={-1}
            onChange={handleVideoFile}
          />
          <input
            ref={coverInputRef}
            type="file"
            accept={FILE_PICKER_ACCEPT}
            aria-label={t('exercisesPage.drawer.media.cover.fileInput')}
            className="sr-only"
            tabIndex={-1}
            onChange={handleCoverFile}
          />
        </>
      )}

      <div className="flex flex-col gap-3">
        <MediaArea
          label={t('exercisesPage.drawer.media.video.label')}
          filled={hasVideo}
          invalid={videoInvalid}
          readOnly={readOnly}
          uploadLabel={t('exercisesPage.drawer.media.video.upload')}
          replaceLabel={t('exercisesPage.drawer.media.video.replace')}
          removeLabel={t('exercisesPage.drawer.media.video.remove')}
          noneLabel={t('exercisesPage.drawer.media.video.none')}
          hint={t('exercisesPage.drawer.media.video.hint')}
          uploadIcon={Video}
          onPick={() => videoInputRef.current?.click()}
          onRemove={() => onVideoChange(EMPTY_VIDEO)}
        >
          {video.file ? (
            <VideoPreview
              key={videoFileUrl ?? 'pending'}
              src={videoFileUrl}
              poster={coverSrc}
              youtubeUrl={null}
              caption={video.file.name}
            />
          ) : (
            <VideoPreview
              src={video.blobUrl}
              poster={coverSrc}
              youtubeUrl={hasYoutube ? youtube : null}
              caption={null}
            />
          )}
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
              onChange={(event) => {
                const next = event.target.value;
                // Typing a link replaces an uploaded or picked video; the cover is not touched.
                onVideoChange(
                  next.trim() === '' ? { ...video, youtubeUrl: '' } : { youtubeUrl: next, blobUrl: null, file: null },
                );
              }}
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
