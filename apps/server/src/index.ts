import {
  ERROR_STATUS,
  isCaregiverToken,
  parseCaregiverLog,
  parseCaregiverRef,
  parseCaregiverRequest,
  parseCaregiverWake,
  type CaregiverCreated,
  type CaregiverLink,
  type CaregiverLogged,
  type CaregiversResponse,
  isHouseholdId,
  parseAccountDeletion,
  parseDeviceRemoval,
  parseDeviceRequest,
  parseJoinRequest,
  parseSignInRequest,
  PROVIDERS,
  type ErrorCode,
  type HouseholdResponse,
  type MeResponse,
  type Provider,
  type SignInResponse,
  type UserId,
} from '@sprig/shared';
import { parseAppleSignInConfig, revokeAppleTokens, type AppleSignInConfig } from './apple.ts';
import { issueSession, parseAuthConfig, verifyIdToken, verifySession, type AuthConfig } from './auth.ts';
import { caregiverPage } from './caregiver-page.ts';
import { Directory, DIRECTORY } from './directory.ts';
import { Household, USER_HEADER } from './household.ts';

export { Directory, Household };

const json = <T extends object>(body: T, status = 200) => Response.json(body, { status });
const fail = (error: ErrorCode) => json({ error }, ERROR_STATUS[error]);
const noContent = () => new Response(null, { status: 204 });
const reply = <T extends object>(result: T | { error: ErrorCode }, status = 200) =>
  'error' in result ? fail(result.error) : json(result, status);
const readJson = (request: Request): Promise<unknown> => request.json().catch(() => undefined);

type Call = {
  request: Request;
  user: UserId;
  directory: DurableObjectStub<Directory>;
  households: DurableObjectNamespace<Household>;
  auth: AuthConfig;
  apple: AppleSignInConfig | undefined;
};

/** Every endpoint but sign-in, by method and path. Each acts on the caller's own household, which it never names. */
const ROUTES: Record<string, (call: Call) => Promise<Response>> = {
  'GET /me': async ({ user, directory }) => json<MeResponse>({ user, household: await directory.householdOf(user) }),

  'POST /household': async ({ user, directory }) => {
    const result = await directory.createHousehold(user);
    if ('error' in result) return fail(result.error);
    return json<HouseholdResponse>({ household: result.household }, result.created ? 201 : 200);
  },

  'DELETE /household': async ({ user, directory }) => {
    await directory.deleteHousehold(user);
    return noContent();
  },

  'POST /household/invite': async ({ user, directory }) => reply(await directory.createInvite(user)),

  'POST /household/join': async ({ request, user, directory }) => {
    const code = parseJoinRequest(await readJson(request));
    return code ? reply(await directory.join(user, code)) : fail('bad_request');
  },

  'POST /household/leave': async ({ user, directory }) => {
    const result = await directory.leave(user);
    return 'error' in result ? fail(result.error) : noContent();
  },

  'POST /caregivers': async ({ request, user, directory }) => {
    const body = parseCaregiverRequest(await readJson(request));
    return body ? reply<CaregiverCreated>(await directory.createCaregiverLink(user, body), 201) : fail('bad_request');
  },

  'GET /caregivers': async ({ user, directory }) => {
    const links = await directory.caregiverLinks(user);
    return 'error' in links ? fail(links.error) : json<CaregiversResponse>({ links });
  },

  'POST /caregivers/renew': async ({ request, user, directory }) => {
    const ref = parseCaregiverRef(await readJson(request));
    return ref ? reply<CaregiverLink>(await directory.renewCaregiverLink(user, ref.id)) : fail('bad_request');
  },

  'POST /caregivers/revoke': async ({ request, user, directory }) => {
    const ref = parseCaregiverRef(await readJson(request));
    if (!ref) return fail('bad_request');
    const result = await directory.revokeCaregiverLink(user, ref.id);
    return 'error' in result ? fail(result.error) : noContent();
  },

  'PUT /device': async ({ request, user, directory }) => {
    const device = parseDeviceRequest(await readJson(request));
    if (!device) return fail('bad_request');
    await directory.registerDevice(user, device);
    return noContent();
  },

  'DELETE /device': async ({ request, user, directory }) => {
    const removal = parseDeviceRemoval(await readJson(request));
    if (!removal) return fail('bad_request');
    await directory.removeDevice(user, removal.install);
    return noContent();
  },

  // Store guidelines: an account can be deleted in the app. The user leaves their household, or deletes it if no one else
  // is in it, and their devices and join attempts are forgotten; nothing else on the server names them. Revoking Apple's
  // tokens is best effort, so a hiccup at Apple doesn't keep someone's data here.
  'DELETE /account': async ({ request, user, directory, auth, apple }) => {
    const deletion = parseAccountDeletion(await readJson(request));
    if (!deletion) return fail('bad_request');
    if (deletion.apple) {
      const verified = await verifyIdToken('apple', deletion.apple.idToken, auth);
      if ('error' in verified) return fail(verified.error);
      if (verified.user !== user) return fail('sign_in_failed');
      if (apple)
        await revokeAppleTokens(deletion.apple.authorizationCode, verified.audience, apple).catch(console.error);
    }
    await directory.deleteAccount(user);
    return noContent();
  },

  // The phone's TinyBase synchronizer, forwarded to the caller's household with the verified user attached. The phone
  // names the household its log belongs to, so a log left over from a household the user left or deleted is turned
  // away instead of merging into their new one.
  'GET /household/sync': async ({ request, user, directory, households }) => {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return fail('upgrade_required');
    const expected = new URL(request.url).searchParams.get('household');
    if (!isHouseholdId(expected)) return fail('bad_request');
    const household = await directory.householdOf(user);
    if (!household) return fail('no_household');
    if (household !== expected) return fail('household_changed');
    const install = new URL(request.url).searchParams.get('install');
    const target = new URL(`/${household}`, request.url);
    if (install) target.searchParams.set('install', install);
    const forwarded = new Request(target, request);
    forwarded.headers.set(USER_HEADER, user);
    return households.getByName(household).fetch(forwarded);
  },
};

const PATHS = new Set(Object.keys(ROUTES).map((route) => route.split(' ')[1]));

async function signIn(provider: Provider, request: Request, config: AuthConfig): Promise<Response> {
  const body = parseSignInRequest(await readJson(request));
  if (!body) return fail('bad_request');
  const verified = await verifyIdToken(provider, body.idToken, config);
  if ('error' in verified) return fail(verified.error);
  return json<SignInResponse>({
    user: verified.user,
    ...(await issueSession(verified.user, config)),
  });
}

/**
 * A caregiver link: no session, the token in the path is the credential. A wrong, revoked or expired token gets
 * link_not_found and nothing else. Each link may make MAX_REQUESTS_PER_MINUTE requests a minute.
 */
async function caregiver(
  request: Request,
  token: string,
  action: string,
  exports: Cloudflare.Exports,
): Promise<Response> {
  const directory = exports.Directory.getByName(DIRECTORY);
  const link = await directory.caregiverLink(token);
  if (!link) return fail('link_not_found');
  if (!(await directory.admit(`caregiver:${link.id}` as UserId))) return fail('too_many_requests');
  const household = exports.Household.getByName(link.household);
  const route = `${request.method} ${action}`;
  if (route === 'GET /data') {
    const view = await household.caregiverView(link);
    return view ? json(view) : fail('link_not_found');
  }
  if (route === 'POST /log') {
    const log = parseCaregiverLog(await readJson(request));
    if (!log) return fail('bad_request');
    const result = await household.caregiverLog(link, log);
    return 'error' in result ? fail(result.error) : json<CaregiverLogged>({ id: log.id }, result.created ? 201 : 200);
  }
  if (route === 'POST /undo') {
    const ref = parseCaregiverRef(await readJson(request));
    if (!ref) return fail('bad_request');
    const result = await household.caregiverUndo(link, ref.id);
    return 'error' in result ? fail(result.error) : noContent();
  }
  if (route === 'POST /wake') {
    const wake = parseCaregiverWake(await readJson(request));
    if (!wake) return fail('bad_request');
    const result = await household.caregiverWake(link, wake.id, wake.at);
    return 'error' in result ? fail(result.error) : noContent();
  }
  return fail(['', '/data', '/log', '/undo', '/wake'].includes(action) ? 'method_not_allowed' : 'not_found');
}

async function handle(request: Request, env: Env, exports: Cloudflare.Exports): Promise<Response> {
  const config = parseAuthConfig(env);
  if (!config) return fail('server_error');
  const { pathname } = new URL(request.url);

  const link = pathname.match(/^\/c\/([^/]+)(\/[a-z]+)?$/);
  // The page is the same for every link, a wrong one too: it asks for the data, which is where the token counts.
  if (link && !link[2] && request.method === 'GET') return caregiverPage();
  if (link)
    return isCaregiverToken(link[1]) ? caregiver(request, link[1], link[2] ?? '', exports) : fail('link_not_found');

  const provider = PROVIDERS.find((name) => pathname === `/auth/${name}`);
  if (provider) return request.method === 'POST' ? signIn(provider, request, config) : fail('method_not_allowed');

  const route = ROUTES[`${request.method} ${pathname}`];
  if (!route) return fail(PATHS.has(pathname) ? 'method_not_allowed' : 'not_found');

  const session = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const user = session && (await verifySession(session, config));
  if (!user) return fail('unauthorized');
  const directory = exports.Directory.getByName(DIRECTORY);
  if (!(await directory.admit(user))) return fail('too_many_requests');
  return route({
    request,
    user,
    directory,
    households: exports.Household,
    auth: config,
    apple: parseAppleSignInConfig(env),
  });
}

export default {
  // Annotated: cloudflare.config.ts infers Env from this module, so an inferred signature is circular.
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handle(request, env, ctx.exports).catch((error: unknown) => {
      console.error(error);
      return fail('server_error');
    });
  },
} satisfies ExportedHandler<Env>;
