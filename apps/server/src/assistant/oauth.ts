// Connecting an assistant: OAuth 2.1 for the MCP endpoint, by @cloudflare/workers-oauth-provider, with Sprig's own
// authorize page. Sprig has no web sign-in, so the page doesn't sign anyone in: it shows a short code, the parent types
// it in the app (Settings › Assistants), already signed in there, and allows it. The page polls until then and
// finishes the sign-in as that parent, for the household they're in.
//
// The provider keeps clients, grants and tokens in KV (OAUTH_KV), tokens only as hashes and each grant's props
// encrypted with its token. Assistants register with a Client ID Metadata Document (MCP 2026-07-28) or, for older
// clients, Dynamic Client Registration.
import { ASSISTANT_SCOPES, isAssistantScope, MCP_PATH, type AssistantScope } from '@sprig/shared';
import {
  AuthorizationError,
  CimdFetchError,
  OAuthProvider,
  type OAuthHelpers,
} from '@cloudflare/workers-oauth-provider';
import { DIRECTORY, hashToken } from '../directory.ts';

/**
 * The provider's name for a member: the SHA-256 of their user id. It stores it in the clear (to list and revoke
 * grants) and refuses a ':', which every Sprig user id has.
 */
export const grantUser = (user: string) => hashToken(`sprig-user:${user}`);

export const AUTHORIZE_PATH = '/authorize';
export const STATUS_PATH = '/authorize/status';
export const TOKEN_PATH = '/oauth/token';
export const REGISTER_PATH = '/oauth/register';

/** What a grant's token carries to the MCP handler (encrypted at rest). */
export type GrantProps = { user: string; household: string; connection: string };
/** What a grant shows in Settings › Assistants, stored in the clear: the assistant's name, and the household's random id
 *  (so a grant from a household the parent has since left isn't listed). */
export type GrantMetadata = { name: string; domain: string | null; household: string };

type Handler = { fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> };

const providers = new Map<string, OAuthProvider<Env>>();

/**
 * The provider for the origin the Worker is reached on: the deployed one, or localhost in development. Its issuer and
 * resource are fixed when it's made. Undefined for an origin OAuth can't serve (plain http on a host that isn't local).
 */
export function providerFor(origin: string, api: Handler, fallback: Handler): OAuthProvider<Env> | undefined {
  let provider = providers.get(origin);
  if (provider) return provider;
  try {
    provider = new OAuthProvider<Env>({
      apiRoute: MCP_PATH,
      apiHandler: api,
      defaultHandler: fallback,
      authorizeEndpoint: AUTHORIZE_PATH,
      tokenEndpoint: TOKEN_PATH,
      clientRegistrationEndpoint: REGISTER_PATH,
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: [...ASSISTANT_SCOPES],
      // Both, so a client asks for both; the parent can turn Log entries off on the phone.
      requiredScopes: [...ASSISTANT_SCOPES],
      resourceMetadata: {
        resource: `${origin}${MCP_PATH}`,
        authorization_servers: [origin],
        bearer_methods_supported: ['header'],
        resource_name: 'Sprig',
      },
      // A connection lives while it's used: 30 days to start, and 30 more from each refresh.
      refreshTokenTTL: 30 * 86_400,
      refreshTokenIdleTTL: 30 * 86_400,
    });
  } catch {
    return undefined;
  }
  providers.set(origin, provider);
  return provider;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const html = (body: string, headers = new Headers(), status = 200) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Frame-Options', 'DENY');
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src 'self'; connect-src 'self'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'",
  );
  return new Response(body, { status, headers });
};

/** The page the browser opens: the code to type in the app, and a form the page posts once it's allowed. */
function codePage(
  details: { clientName: string; clientDomain?: string; redirectHost: string; redirectIsLoopback: boolean },
  code: string,
  handle: string,
  secret: string,
): string {
  const name = escape(details.clientName);
  const pretty = `${code.slice(0, 3)}-${code.slice(3)}`;
  const origin = details.clientDomain
    ? `Published by <strong>${escape(details.clientDomain)}</strong>.`
    : 'This app named itself; its name is not verified.';
  return page(
    `Connect ${name} to Sprig`,
    `<h1>Connect ${name} to Sprig</h1>
<p class="sub">${origin} Access goes to <strong>${escape(details.redirectHost)}</strong>.</p>
${details.redirectIsLoopback ? '<p class="warn">This sends access to an app on this computer. Go on only if you just started connecting from it.</p>' : ''}
<hr>
<p>On your phone, open <strong>Sprig › Settings › Assistants</strong>, tap <strong>Connect an assistant</strong> and type this code:</p>
<p class="code" aria-label="${[...code].join(' ')}">${pretty}</p>
<p class="sub" id="state">Waiting for your phone. The code works for 10 minutes.</p>
<form method="post" id="done">
  <input type="hidden" name="handle" value="${escape(handle)}">
  <input type="hidden" name="secret" value="${escape(secret)}">
  <noscript><p><button name="decision" value="approve">I allowed it on my phone</button></p></noscript>
  <p><button name="decision" value="deny" class="quiet">Cancel</button></p>
</form>
<script>
(() => {
  const form = document.getElementById('done');
  const state = document.getElementById('state');
  const finish = () => { const d = document.createElement('input'); d.type = 'hidden'; d.name = 'decision'; d.value = 'approve'; form.append(d); form.submit(); };
  const poll = async () => {
    try {
      const r = await fetch('${STATUS_PATH}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: ${JSON.stringify(secret)} }) });
      const { status } = await r.json();
      if (status === 'approved') { state.textContent = 'Allowed. Finishing…'; return finish(); }
      if (status === 'gone') { state.textContent = 'This code expired. Start connecting again from ${name}.'; return; }
    } catch {}
    setTimeout(poll, 2000);
  };
  setTimeout(poll, 2000);
})();
</script>`,
  );
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title>
<style>
@font-face { font-family: Allo; src: url('/fonts/AlloVariable.ttf') format('truetype'); font-weight: 100 900; font-display: swap; }
:root { --ink: #15181c; --secondary: #5e656d; --paper: #ffffff; --hairline: #dfe2e5; --amber: #b75905; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --ink: #f1f3f5; --secondary: #a3aab2; --paper: #111316; --hairline: #2f343a; --amber: #f59749; } }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: Allo, ui-rounded, system-ui, sans-serif; font-size: 17px; line-height: 1.4; }
main { width: min(520px, 100% - 40px); margin: 0 auto; padding: 40px 0 80px; }
h1 { font-size: 28px; font-weight: 700; margin: 0 0 8px; }
.sub { color: var(--secondary); font-size: 15px; margin: 4px 0; }
.warn { color: var(--amber); font-size: 15px; }
hr { border: 0; height: 1px; background: var(--hairline); margin: 24px 0; }
.code { font-size: 48px; font-weight: 700; letter-spacing: 0.08em; margin: 16px 0; font-variant-numeric: tabular-nums; }
button { font: inherit; font-size: 17px; font-weight: 600; color: var(--paper); background: var(--ink); border: 0; border-radius: 12px; padding: 12px 20px; cursor: pointer; }
button.quiet { color: var(--secondary); background: none; padding: 12px 0; font-weight: 500; }
</style></head><body><main>${body}</main></body></html>`;
}

const problem = (message: string, status = 400) =>
  html(page('Sprig', `<h1>Couldn't connect</h1><p>${escape(message)}</p>`), new Headers(), status);

/** GET shows the code; POST finishes (allowed on the phone) or cancels. */
export async function authorize(request: Request, env: Env, exports: Cloudflare.Exports): Promise<Response> {
  const oauth = (env as Env & { OAUTH_PROVIDER: OAuthHelpers }).OAUTH_PROVIDER;
  const directory = exports.Directory.getByName(DIRECTORY);
  try {
    if (request.method === 'GET') {
      const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      if (!(await directory.admit(`ip:${ip}` as never))) return problem('Too many tries. Wait a minute.', 429);
      const auth = await oauth.parseAuthRequest(request);
      const details = await oauth.describeConsent(auth);
      const scopes = (details.scope.length ? details.scope : [...ASSISTANT_SCOPES]).filter(isAssistantScope);
      const consent = await oauth.beginConsent(auth);
      const { secret, code } = await directory.createAssistantCode({
        name: details.clientName.slice(0, 100),
        domain: details.clientDomain ?? null,
        redirectHost: details.redirectHost,
        local: details.redirectIsLoopback,
        scopes: scopes.length ? scopes : [...ASSISTANT_SCOPES],
      });
      return html(codePage(details, code, consent.handle, secret), consent.headers);
    }
    if (request.method === 'POST') {
      const form = await request.formData();
      const field = (name: string) => {
        const value = form.get(name);
        return typeof value === 'string' ? value : '';
      };
      const handle = field('handle');
      if (form.get('decision') !== 'approve') {
        const denied = await oauth.denyConsent(request, handle);
        return new Response(null, { status: 302, headers: denied.headers });
      }
      const taken = await directory.takeAssistantCode(field('secret'));
      if (!taken) return problem("This code wasn't allowed in the app yet, or it expired. Start connecting again.");
      const approved = await oauth.approveConsent(request, handle, { scope: taken.scopes });
      const details = await oauth.describeConsent(approved.request);
      const scope: AssistantScope[] = taken.scopes;
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request,
        userId: await grantUser(taken.user),
        metadata: {
          name: details.clientName.slice(0, 100),
          domain: details.clientDomain ?? null,
          household: taken.household,
        } satisfies GrantMetadata,
        scope,
        props: { user: taken.user, household: taken.household, connection: crypto.randomUUID() } satisfies GrantProps,
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    }
    return new Response(null, { status: 405 });
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
    if (error instanceof AuthorizationError) return problem(error.description ?? 'This request is not valid.');
    if (error instanceof CimdFetchError) return problem("This app couldn't be verified.");
    throw error;
  }
}

/** The page's poll: has the parent allowed it yet? */
export async function authorizeStatus(request: Request, exports: Cloudflare.Exports): Promise<Response> {
  const body = (await request.json().catch(() => undefined)) as { secret?: unknown } | undefined;
  const secret = typeof body?.secret === 'string' ? body.secret : '';
  const status = secret ? await exports.Directory.getByName(DIRECTORY).assistantCodeStatus(secret) : 'gone';
  return Response.json({ status }, { headers: { 'Cache-Control': 'no-store' } });
}
