import {
  err,
  getTypedScopeFunctions,
  handle as h,
  loggedIn,
  scopeError,
} from '##/db/lib/utilities.js';

import { UserModule as M } from './__types/module-types';
import type { ResolverContext } from '##/db/graph.js';
import { generateKey } from '##/util/generate.js';
import { DBUser } from './source';
import {
  getPasswordless,
  passwordlessDeleteCredential,
} from '##/auth/passkeys.js';
import {
  Credential,
  RegisterOptions,
} from '@passwordlessdev/passwordless-nodejs';
import { AxiosError } from 'axios';
import { prepEmail } from '##/util/textTransform.js';
import { createHash } from 'node:crypto';
import { DBType } from '##/db/lib/Model.js';
import { unixNow } from '@epc/date-ts';

const { scopeDiff, scoped } = getTypedScopeFunctions<ResolverContext>();

export const getUsers = h<M.QueryResolvers['users']>(
  loggedIn(),
  ({ sources }) => {
    return sources.user.getAll();
  }
);

export const getUser = h<M.QueryResolvers['user']>(
  loggedIn(),
  ({ sources, args: { id } }) => {
    return sources.user.get(id);
  }
);

export const getUserFromEmail = h<M.QueryResolvers['userFromEmail']>(
  loggedIn(),
  async ({ sources, args: { email } }) => {
    const resp = await sources.user.findBy('email', prepEmail(email));
    if (!resp.length) return null;
    return resp[0];
  }
);

export const getUserFromAuth = h<M.QueryResolvers['userFromAuth']>(
  ({ sources, userId }) => {
    if (!userId) throw scopeError();

    return sources.user.get(userId);
  }
);

export const getUserSECURE = h<M.QueryResolvers['userSECURE']>(
  scoped('__SECURE'),
  async ({ sources, args: { id } }) => {
    const resp = await sources.user.get(id);
    if (!resp) return null;

    return {
      user: resp,
      secret: resp.secret,
    };
  }
);

export const userCreate = h<M.MutationResolvers['userCreate']>(
  scoped('ADMIN'),
  async ({ sources, args: newUser, scope, userId }) => {
    const nu = newUser as DBUser;
    nu.email = prepEmail(nu.email);

    const u = await sources.user.findBy('email', nu.email);
    if (u.length) throw err('USER_ALREADY_EXISTS');

    if (nu.scope?.length && !scopeDiff(scope, `ADMIN`)) throw scopeError();

    // check that trusted user ids are real users
    if (nu.trustedUserIds?.length) {
      for (const id of nu.trustedUserIds) {
        if (!(await sources.user.get(id))) throw err('INVALID_TRUSTED_USER');
      }
    }

    // set invitedUser to current user if none
    if (!newUser.invitedById) nu.invitedById = userId ?? undefined;

    const secret = await generateKey();
    nu.secret = secret;

    return sources.user.create(nu);
  }
);

export const userUpdate = h<M.MutationResolvers['userUpdate']>(
  async ({
    sources,
    args: { trustedUserAdd, trustedUserRemove, ...args },
    scope,
    userId,
  }) => {
    const updates = args as Partial<DBUser>;
    // extract user id and check scope
    const id = args.id;
    delete updates.id;
    if (!(userId === id || scopeDiff(scope, `ADMIN`))) throw scopeError();

    const u = await sources.user.get(id);
    if (!u) throw err('USER_NOT_FOUND');

    // user shouldn't be able to update their own scope without permissions
    if (updates.scope?.length && !scopeDiff(scope, `ADMIN`)) throw scopeError();

    if (args.email?.length) {
      args.email = prepEmail(args.email);
      if (args.email !== u.email) {
        const ue = await sources.user.findBy('email', args.email);
        if (ue.length) throw err('EMAIL_ALREADY_TAKEN');
      }
    }

    // handle trusted users changes...
    if (
      trustedUserAdd?.length &&
      !trustedUserAdd.some((c) => u.trustedUserIds?.includes(c))
    ) {
      for (const id of trustedUserAdd)
        if (!(await sources.user.get(id))) throw err('INVALID_TRUSTED_USER');
      updates.trustedUserIds = [...(u.trustedUserIds ?? []), ...trustedUserAdd];
    }
    if (trustedUserRemove?.length) {
      updates.trustedUserIds = u.trustedUserIds?.filter(
        (it) => !trustedUserRemove.includes(it)
      );
    }

    return sources.user.update(id, updates);
  }
);

export const userDelete = h<M.MutationResolvers['userDelete']>(
  async ({ sources, args: { id }, scope, userId }) => {
    if (!(userId === id || scopeDiff(scope, `ADMIN`))) throw scopeError();

    return sources.user.delete(id);
  }
);

export const userNotifUpdate = h<M.MutationResolvers['userNotifUpdate']>(
  loggedIn(),
  async ({ sources, args: { id, notifs }, scope, userId }) => {
    if (userId !== id && !scopeDiff(scope, 'ADMIN')) throw scopeError();

    const u = await sources.user.get(id);
    if (!u) throw err('USER_NOT_FOUND');

    const updatedNotifs = {
      ...u.notifs,
      ...Object.fromEntries(
        Object.entries(notifs).filter(([_, v]) => v !== undefined && v !== null)
      ),
    };
    notifs = updatedNotifs;

    return sources.user.update(id, { notifs });
  }
);

export const userResetSecret = h<M.MutationResolvers['userResetSecret']>(
  async ({ sources, args: { id }, scope, userId }) => {
    if (!(userId === id || scopeDiff(scope, `ADMIN`))) throw scopeError();

    const u = await sources.user.get(id);
    if (!u) throw err('USER_NOT_FOUND');

    return sources.user.update(id, {
      secret: await generateKey(),
    });
  }
);

export const userCreateCredential = h<
  M.MutationResolvers['userCreateCredential']
>(async ({ sources, userId }) => {
  if (!userId) throw scopeError();
  const user = await sources.user.get(userId);
  if (!user) throw err('USER_NOT_FOUND'); // this should never happen...

  const opts = new RegisterOptions();
  opts.userId = user.id;
  opts.username = user.email;
  const { token } = await getPasswordless().createRegisterToken(opts).catch((e) => {
    throw err('SERVER_ERROR', undefined, e);
  });

  return token;
});

export const userDeleteCredential = h<
  M.MutationResolvers['userDeleteCredential']
>(async ({ args: { id }, userId }) => {
  if (!userId) throw scopeError();

  // list user credentials
  const cs = await getPasswordless().listCredentials(userId).catch(() => {});
  if (!cs?.length) throw err('NO_CREDENTIALS_FOUND');

  // attempt to find the requested credential
  const c = cs.find((it) => it.descriptor.id === id);
  if (!c) throw err('CREDENTIAL_NOT_FOUND');

  // attempt deletion
  await passwordlessDeleteCredential(id).catch((err) => {
    throw err(
      'FAILED_TO_DELETE',
      undefined,
      err instanceof AxiosError ? err.response?.data : err
    );
  });

  // return deleted credential
  return parseCredential(c);
});

export const userLogLogin = h<M.MutationResolvers['userLogLogin']>(
  scoped('__SECURE'),
  async ({ sources, args: { id } }) => {
    const user = await sources.user.get(id);
    if (!user) throw err('USER_NOT_FOUND');

    sources.user.update(id, { lastLogin: unixNow() });

    return true;
  },
);

export const getUserCredentials = h<M.UserResolvers['credentials']>(
  async ({ parent: { id }, scope, userId }) => {
    if (!scopeDiff(scope, 'ADMIN') && userId !== id) throw scopeError();

    return (await getPasswordless().listCredentials(id)).map(parseCredential);
  }
);

export const getUserAvatarUrl = h<M.UserResolvers['avatarUrl']>(
  ({ parent: { email } }) => {
    const hash = createHash('sha256')
      .update(email.trim().toLowerCase())
      .digest('hex');
    const url = `https://gravatar.com/avatar/${hash}?s=256&d=https%3A%2F%2Fwww.elmpoint.org%2Fmp.png`;

    return url;
  }
);

export const getUserScope = h<M.UserResolvers['scope']>(
  ({ parent: { scope, id }, scope: requesterScope, userId }) => {
    if (!scopeDiff(requesterScope, 'ADMIN') && userId !== id)
      throw scopeError();
    return scope;
  }
);

export const getUserTrustedUsers = h<M.UserResolvers['trustedUsers']>(
  async ({ sources, parent, scope, userId }) => {
    const user = parent as DBType<DBUser>;
    if (!scopeDiff(scope, 'ADMIN') && userId !== user.id) throw scopeError();

    return (await sources.user.getMultiple(user.trustedUserIds ?? [])).filter(
      (it): it is DBType<DBUser> => it !== undefined
    );
  }
);

export const getUserTrustedBy = h<M.UserResolvers['trustedBy']>(
  async ({ sources, parent: { id }, scope, userId }) => {
    if (!scopeDiff(scope, 'ADMIN') && userId !== id) throw scopeError();
    const users = await sources.user.getAll();
    return users.filter((user) => user.trustedUserIds?.includes(id));
  }
);

export const getUserTrustsYou = h<M.UserResolvers['trustsYou']>(
  ({ parent, userId }) => {
    const { trustedUserIds, id: requestedUserId } = parent as DBType<DBUser>;

    if (!userId) return false;
    if (userId === requestedUserId) return true;
    return !!trustedUserIds?.includes(userId);
  }
);

export const getUserCooldowns = h<M.UserResolvers['cooldowns']>(
  async ({ sources, parent: { id }, scope, userId: authUserId }) => {
    if (!scopeDiff(scope, 'ADMIN') && id !== authUserId) throw scopeError();
    return (await sources.userCooldown.findBy('userId', id))?.[0];
  }
);

export const getUserInvitedBy = h<M.UserResolvers['invitedBy']>(
  async ({ sources, parent }) => {
    const { invitedById } = parent as DBType<DBUser>;
    if (!invitedById) return null;

    return sources.user.get(invitedById);
  }
);

// util: parse passwordless credential
function parseCredential(c: Credential) {
  return {
    ...c,
    id: c.descriptor.id,
    createdAt: c.createdAt?.toString(),
    lastUsedAt: c.lastUsedAt?.toString(),
  };
}
