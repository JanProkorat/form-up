import { api } from '@/api/client';
import { getErrorStatus, isNetworkError } from '@/api/errors';
import { ALLOWED_TYPES, MAX_PHOTO_BYTES, normalizeType } from '@/api/photos';
import type { PickedPhoto } from '@/api/photos';
import type { ConversationDto, MessageDto, SendMessageResponse } from '@/api/generated';

export type Conversation = ConversationDto;
export type ChatMessage = MessageDto;

/** Query-key prefix for the conversation list; realtime events invalidate it. */
export const CONVERSATIONS_QUERY_KEY = ['conversations'] as const;
/** Query-key prefix shared by every conversation's messages. */
export const CONVERSATION_MESSAGES_QUERY_KEY = ['conversation-messages'] as const;
export const conversationMessagesQueryKey = (conversationId: string) =>
  [...CONVERSATION_MESSAGES_QUERY_KEY, conversationId] as const;

/** Messages per page; older history loads page by page as the user scrolls up. */
export const MESSAGES_PAGE_SIZE = 50;

/** Longest message text the server accepts. */
export const MESSAGE_MAX_LENGTH = 4000;

/** The signed-in client's live conversations, newest activity first. */
export function fetchConversations(signal?: AbortSignal): Promise<Conversation[]> {
  return api.getConversationsEndpoint(false, undefined, signal);
}

/** One page of a chat's messages, newest first; `cursor` is null on the last page. */
export type MessagesPage = { items: ChatMessage[]; cursor: string | null };

/** Fetches one page of a chat; pass the previous page's cursor for older messages. */
export async function fetchMessagesPage(
  conversationId: string,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<MessagesPage> {
  const response = await api.getMessagesEndpoint(conversationId, MESSAGES_PAGE_SIZE, cursor, signal);
  return { items: response.items ?? [], cursor: response.cursor ?? null };
}

/** Joins pages in order; a later duplicate id is dropped so the newest copy wins. */
export function flattenMessagePages(pages: readonly MessagesPage[]): ChatMessage[] {
  const seen = new Set<string>();
  const result: ChatMessage[] = [];
  for (const page of pages) {
    for (const message of page.items) {
      if (message.id) {
        if (seen.has(message.id)) continue;
        seen.add(message.id);
      }
      result.push(message);
    }
  }
  return result;
}

/** Sends a message; repeating the same `clientMessageId` returns the original message instead of a duplicate. */
export function sendMessage(
  conversationId: string,
  text: string,
  clientMessageId: string,
): Promise<SendMessageResponse> {
  return api.sendMessageEndpoint(conversationId, { text, clientMessageId });
}

export function markConversationRead(conversationId: string): Promise<void> {
  return api.markConversationReadEndpoint(conversationId);
}

/** A picked chat image; width and height are layout hints for the receiver. */
export type ChatImage = PickedPhoto & { width?: number; height?: number };

export type ChatImageFailure =
  | 'tooLarge'
  | 'unsupportedType'
  | 'unreadable'
  | 'upload'
  | 'rejected'
  | 'gone'
  | 'network'
  | 'generic';

/** Thrown before the send is made; `failure` picks the message shown to the user. */
export class ChatImageError extends Error {
  readonly failure: ChatImageFailure;

  constructor(failure: ChatImageFailure) {
    super(`Chat image failed: ${failure}`);
    this.name = 'ChatImageError';
    this.failure = failure;
  }
}

/** Maps anything `sendChatImage` can throw to the failure the screen shows. */
export function classifyChatImageError(error: unknown): ChatImageFailure {
  if (error instanceof ChatImageError) return error.failure;
  if (isNetworkError(error)) return 'network';
  switch (getErrorStatus(error)) {
    case 413:
      return 'tooLarge';
    case 404:
      return 'gone';
    case 400:
      return 'rejected';
    default:
      return 'generic';
  }
}

/**
 * Sends one image with optional text: signed upload URL, direct PUT, then the message that
 * references the upload. Always online; a failed attempt starts again with a fresh upload.
 */
export async function sendChatImage(
  conversationId: string,
  image: ChatImage,
  text: string,
  clientMessageId: string,
): Promise<SendMessageResponse> {
  let blob: Blob;
  try {
    blob = await (await fetch(image.uri)).blob();
  } catch {
    throw new ChatImageError('unreadable');
  }
  const contentType = normalizeType(image.mimeType ?? blob.type);
  if (!ALLOWED_TYPES.has(contentType)) throw new ChatImageError('unsupportedType');
  const sizeBytes = image.fileSize ?? blob.size;
  if (sizeBytes > MAX_PHOTO_BYTES) throw new ChatImageError('tooLarge');

  const { uploadUrl, uploadId } = await api.generateChatImageUploadUrlEndpoint(conversationId, {
    contentType,
    sizeBytes,
  });
  if (!uploadUrl || !uploadId) throw new ChatImageError('upload');

  // Plain fetch on purpose: the shared client would add the bearer token, and blob storage
  // must only ever see the query signature.
  let put: Response;
  try {
    put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: blob });
  } catch {
    throw new ChatImageError('upload');
  }
  if (!put.ok) throw new ChatImageError('upload');

  const caption = text.trim();
  return api.sendMessageEndpoint(conversationId, {
    text: caption.length > 0 ? caption : undefined,
    imageUploadId: uploadId,
    imageWidth: image.width,
    imageHeight: image.height,
    clientMessageId,
  });
}
