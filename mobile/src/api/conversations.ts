import { api } from '@/api/client';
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
