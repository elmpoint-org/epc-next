import { cache } from 'react';
import { cookies } from 'next/headers';

import { type ResultOf } from '@graphql-typed-document-node/core';

import { type Children } from '@/util/propTypes';
import { type CookieOpts } from '@/util/cookies';
import { isTokenExpired } from '@/util/extractTokenData';
import { graph, graphql } from '@/query/graphql';

import { UserCtxProvider } from './context';

const GET_USER_FROM_AUTH = graphql(`
  query UserFromAuth {
    userFromAuth {
      id
      name
      firstName
      email
      scope
      avatarUrl
    }
  }
`);
export type AuthUser = NonNullable<
  ResultOf<typeof GET_USER_FROM_AUTH>['userFromAuth']
>;

export async function getUser() {
  // get stored auth token
  const token = (await cookies()).get('USER_AUTH' as CookieOpts);
  if (!token) return null;

  // short-circuit expired tokens without a network round trip
  if (isTokenExpired(token.value)) return false;

  // verify token and get user info. an undefined result means the request
  // itself failed, so the auth state is unknown rather than invalid.
  const data = await authorizeUser(token.value);
  if (!data) return;
  return data.userFromAuth ?? false;
}

export async function getServerAuth() {
  const t = (await cookies()).get('USER_AUTH' as CookieOpts);

  if (!t) return '';
  return `Bearer ${t.value}`;
}

export const authorizeUser = cache(async (token: string) =>
  graph
    .request(GET_USER_FROM_AUTH, {}, { authorization: `Bearer ${token}` })
    .catch(() => {}),
);

export async function UserProvider({ children }: Children) {
  // an invalid (`false`) or unverifiable (`undefined`) token both render as
  // logged out; the cookie is left alone either way
  const user = (await getUser()) || null;

  return (
    <>
      <UserCtxProvider user={user}>
        {/*  */}
        {children}
      </UserCtxProvider>
    </>
  );
}
