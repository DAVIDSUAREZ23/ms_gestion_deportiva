// Eventos internos que publican los servicios y consume ChatGateway.
export const CHAT_EVENTS = {
  MESSAGE_CREATED: 'chat.message.created',
  FRIEND_REQUEST_CREATED: 'chat.friend_request.created',
  FRIEND_REQUEST_UPDATED: 'chat.friend_request.updated',
  CONVERSATION_UPDATED: 'chat.conversation.updated',
} as const;
