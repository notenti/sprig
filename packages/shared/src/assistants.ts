// Assistants: a household member connects an AI assistant (an MCP client such as Claude) to the household, so it can
// read the baby's entries and log new ones through the Worker's MCP endpoint (MCP_PATH). The assistant signs in with
// OAuth; Sprig has no web sign-in, so the authorize page shows a short code and the parent allows it from their phone,
// already signed in. An assistant acts as that parent: what it logs is theirs (`loggedBy`), and it reaches only the
// household they're in when they allow it. It can't edit or delete entries, except undo what it logged itself.
//
// With the session, from the app:
//   POST   /assistants/check     AssistantCodeRequest -> AssistantRequest (what's asking, before Allow)
//   POST   /assistants/approve   AssistantApproval -> 204
//   GET    /assistants           -> AssistantsResponse (the caller's connected assistants)
//   POST   /assistants/revoke    AssistantRef -> 204
//
// OAuth and MCP, from the assistant (no session):
//   /.well-known/oauth-protected-resource/mcp, /.well-known/oauth-authorization-server, /authorize, /oauth/token,
//   /oauth/register, /mcp
import { parseInviteCode, type InviteCode } from './api.ts';

/** Where the MCP server answers, on the sync Worker. A parent pastes `<server>/mcp` into their assistant. */
export const MCP_PATH = '/mcp';

/** `sprig:read` reads the baby's entries; `sprig:log` adds entries and undoes its own. */
export const ASSISTANT_SCOPES = ['sprig:read', 'sprig:log'] as const;
export type AssistantScope = (typeof ASSISTANT_SCOPES)[number];
export const isAssistantScope = (value: unknown): value is AssistantScope =>
  typeof value === 'string' && (ASSISTANT_SCOPES as readonly string[]).includes(value);

/** How long the authorize page's code works. */
export const ASSISTANT_CODE_MS = 10 * 60_000;
/** How long an undo reaches back for what an assistant logged. */
export const ASSISTANT_UNDO_MS = 48 * 3600_000;

/** The code the authorize page shows, as typed (case, spaces and the dash don't matter, like an invite code). */
export type AssistantCodeRequest = { code: string };
/**
 * What's asking to connect. `name` comes from the assistant itself; `domain` is set only when the assistant publishes
 * its details on a domain it controls (a Client ID Metadata Document), so the name can be trusted. `redirectHost`
 * is where the access goes; `local` is true when that's an app on the computer that asked.
 */
export type AssistantRequest = {
  name: string;
  domain: string | null;
  redirectHost: string;
  local: boolean;
  scopes: AssistantScope[];
  expiresAt: number;
};
/** Allow: the scopes the parent left on (at least `sprig:read`). */
export type AssistantApproval = { code: string; scopes: AssistantScope[] };
/** A connected assistant. `id` is its OAuth grant; `connectedAt` in ms. */
export type Assistant = {
  id: string;
  name: string;
  domain: string | null;
  scopes: AssistantScope[];
  connectedAt: number;
};
export type AssistantsResponse = { assistants: Assistant[] };
export type AssistantRef = { id: string };

const fieldsOf = (body: unknown): Record<string, unknown> | undefined =>
  typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : undefined;

export function parseAssistantCode(body: unknown): InviteCode | undefined {
  const code = fieldsOf(body)?.code;
  return typeof code === 'string' ? parseInviteCode(code) : undefined;
}

export function parseAssistantApproval(body: unknown): { code: InviteCode; scopes: AssistantScope[] } | undefined {
  const fields = fieldsOf(body);
  const code = typeof fields?.code === 'string' ? parseInviteCode(fields.code) : undefined;
  const scopes = fields?.scopes;
  if (!code || !Array.isArray(scopes) || !scopes.every(isAssistantScope) || !scopes.includes('sprig:read'))
    return undefined;
  return { code, scopes: ASSISTANT_SCOPES.filter((scope) => scopes.includes(scope)) };
}

export function parseAssistantRef(body: unknown): AssistantRef | undefined {
  const id = fieldsOf(body)?.id;
  return typeof id === 'string' && id.length > 0 && id.length <= 200 ? { id } : undefined;
}
