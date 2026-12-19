import { MessageModel } from 'src/chat21-core/models/message';

/**
 * Who wrote a received message: a person (human agent) or the chatbot.
 *
 * On the server the chatbot writes both as "bot_<id>" and as the bare "<id>" (the Reply actions carry
 * attributes.flowAttributes.chatbot_id, but not every bot message does). So the bot ids are taken from
 * the conversation itself: senders "bot_<id>" and the MEMBER_JOINED_GROUP messages of "bot_<id>".
 * A sender with one of those ids, with or without "bot_", is the chatbot.
 */
export function chatbotIds(messages: MessageModel[] | null | undefined): Set<string> {
  const ids = new Set<string>();
  const addBot = (value: any) => {
    if (typeof value === 'string' && value.startsWith('bot_') && value.length > 4) {
      ids.add(value.substring(4));
    }
  };
  for (const m of messages || []) {
    if (!m) { continue; }
    addBot((m as any).sender);
    const label = (m as any).attributes?.messagelabel;
    if (label?.key === 'MEMBER_JOINED_GROUP') {
      addBot(label.parameters?.member_id);
    }
    const chatbotId = (m as any).attributes?.flowAttributes?.chatbot_id;
    if (typeof chatbotId === 'string' && chatbotId) {
      ids.add(chatbotId);
    }
  }
  return ids;
}

/**
 * True when a received message was written by a person (an agent), not by the chatbot or the system.
 * The visitor's own messages never get here (they are MESSAGE_TYPE_MINE).
 */
export function isHumanAgentMessage(message: MessageModel | null | undefined, botIds: Set<string>): boolean {
  if (!message) { return false; }
  const sender = (message as any).sender;
  if (typeof sender !== 'string' || !sender) { return false; }
  if (sender === 'system' || ((message as any).sender_fullname || '').toString().trim().toLowerCase() === 'system') { return false; }
  if (sender.startsWith('bot_') || botIds.has(sender)) { return false; }
  const attributes = (message as any).attributes || {};
  if (attributes.flowAttributes?.chatbot_id || attributes.intentName) { return false; }
  if (attributes.subtype === 'info') { return false; }
  return true;
}
