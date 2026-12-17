// Assistants (packages/shared/src/assistants.ts): an AI assistant such as Claude, connected to the household through
// the server's MCP endpoint. The assistant's sign-in page shows a code; this phone, already signed in, checks what's
// asking and allows it. Each member sees and disconnects the assistants they connected.
import {
  MCP_PATH,
  type Assistant,
  type AssistantRequest,
  type AssistantScope,
  type AssistantsResponse,
} from '@sprig/shared';
import { SERVER_URL } from './config';
import { currentServer, request } from './session';

export type { Assistant, AssistantRequest };

/** The address to paste into the assistant: this phone's server (a local one in a debug build), then /mcp. */
export const mcpUrl = () => `${(currentServer() ?? SERVER_URL).replace(/\/$/, '')}${MCP_PATH}`;

export const assistants = async () => (await request<AssistantsResponse>('/assistants')).assistants;

export const checkAssistant = (code: string) =>
  request<AssistantRequest>('/assistants/check', { method: 'POST', body: JSON.stringify({ code }) });

export const allowAssistant = (code: string, scopes: AssistantScope[]) =>
  request<void>('/assistants/approve', { method: 'POST', body: JSON.stringify({ code, scopes }) });

export const disconnectAssistant = (id: string) =>
  request<void>('/assistants/revoke', { method: 'POST', body: JSON.stringify({ id }) });
