import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  CONVERSATIONS_QUERY_KEY,
  conversationMessagesQueryKey,
  sendChatImage,
} from '@/api/conversations';
import type { ChatImage } from '@/api/conversations';
import { newClientId } from '@/lib/outbox/id';

type Variables = { image: ChatImage; text: string };

/**
 * Sends one image with optional text. Online only, so it does not go through the outbox: the
 * caller keeps the picked image until the server has taken it, and a retry uploads again.
 */
export function useSendChatImage(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ image, text }: Variables) => sendChatImage(conversationId, image, text, newClientId()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: conversationMessagesQueryKey(conversationId) });
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY_KEY });
    },
  });
}
