import { chatbotIds, isHumanAgentMessage } from './human-agent-message';

// shapes of a real stage conversation (chatbot with and without "bot_", agent writing without joining)
const BOT = '6b255533d7e4fd001369dc8c';
const AGENT = '6790b6c75ee3a700132d046f';
const conversation: any[] = [
  { sender: 'system', sender_fullname: 'System', attributes: { subtype: 'info', messagelabel: { key: 'MEMBER_JOINED_GROUP', parameters: { member_id: 'bot_' + BOT } } } },
  { sender: BOT, sender_fullname: 'Agente appuntamenti', text: 'Buongiorno!', attributes: { intentName: 'welcome', flowAttributes: { chatbot_id: BOT } } },
  { sender: 'bot_' + BOT, sender_fullname: 'Agente appuntamenti', text: 'Per quale servizio?', attributes: { attachment: { type: 'template' } } },
  { sender: AGENT, sender_fullname: 'Dariodepa75  ', text: 'ciao', attributes: { updateconversation: false, channel: 'chat21' } },
];

describe('human agent messages', () => {
  const ids = chatbotIds(conversation);

  it('collects the chatbot ids from "bot_" senders, joins and chatbot_id', () => {
    expect(ids.has(BOT)).toBeTrue();
    expect(ids.has(AGENT)).toBeFalse();
  });

  it('an agent writing in the conversation is a person', () => {
    expect(isHumanAgentMessage(conversation[3], ids)).toBeTrue();
  });

  it('the chatbot is never a person, with or without "bot_"', () => {
    expect(isHumanAgentMessage(conversation[1], ids)).toBeFalse();
    expect(isHumanAgentMessage(conversation[2], ids)).toBeFalse();
    // a bare bot id without chatbot_id is still recognised from the rest of the conversation
    expect(isHumanAgentMessage({ sender: BOT, sender_fullname: 'Agente', text: 'x', attributes: {} } as any, ids)).toBeFalse();
  });

  it('system and info messages are not a person', () => {
    expect(isHumanAgentMessage(conversation[0], ids)).toBeFalse();
    expect(isHumanAgentMessage({ sender: 'x', sender_fullname: 'System', text: 'y' } as any, ids)).toBeFalse();
  });

  it('works without any chatbot in the conversation', () => {
    expect(isHumanAgentMessage(conversation[3], chatbotIds([]))).toBeTrue();
    expect(isHumanAgentMessage(null, new Set())).toBeFalse();
  });
});
