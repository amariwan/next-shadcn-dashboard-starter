// @server-only
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Talks to an external AI backend. No model runtime or local persistence is
 * required, and the backend stays optional until this module is installed.
 */
export async function chat(messages: ChatMessage[]): Promise<string> {
  const baseUrl = process.env.AI_API_URL;
  const apiKey = process.env.AI_API_KEY;
  if (!baseUrl || !apiKey) throw new Error('AI_API_URL and AI_API_KEY are required');
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ messages })
  });
  if (!response.ok) throw new Error(`AI backend responded ${response.status}`);
  const data: unknown = await response.json();
  if (typeof data === 'object' && data !== null && 'content' in data) {
    const content = (data as { content?: unknown }).content;
    if (typeof content === 'string') return content;
  }
  return '';
}
