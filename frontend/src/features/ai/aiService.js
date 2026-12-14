import { apiRequest } from '../../api/client';

export async function askPublicHelp(content, language = 'en') {
  return apiRequest('/ai/public-help', {
    method: 'POST',
    body: JSON.stringify({ content, language }),
  });
}

export async function listAiConversations() {
  return apiRequest('/ai/conversations');
}

export async function getAiConversation(conversationId) {
  return apiRequest(`/ai/conversations/${conversationId}`);
}

export async function createAiConversation({ title = 'Homepage Chat', mode = 'help', caseId = null, language = 'en' } = {}) {
  return apiRequest('/ai/conversations', {
    method: 'POST',
    body: JSON.stringify({
      title,
      mode,
      case_id: caseId,
      language,
    }),
  });
}

export async function sendAiMessage(conversationId, content, language = 'en') {
  return apiRequest(`/ai/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content, language }),
  });
}
