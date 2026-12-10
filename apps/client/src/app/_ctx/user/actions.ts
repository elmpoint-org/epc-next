'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

import { CookieOpts } from '@/util/cookies';
import { isDev } from '@/util/dev';
import { getTokenSecondsRemaining } from '@/util/extractTokenData';

import { AUTH_EXPIRES_AFTER_DAYS } from '@/CONSTANTS';

export async function login(token: string) {
  const remaining = getTokenSecondsRemaining(token);

  (await cookies()).set('USER_AUTH' as CookieOpts, token, {
    maxAge: remaining ?? AUTH_EXPIRES_AFTER_DAYS * 24 * 60 * 60,
    secure: !isDev,
  });
}

export async function logout() {
  (await cookies()).delete('USER_AUTH' as CookieOpts);
}

export async function invalidateUser() {
  await revalidatePath('/', 'layout');
}
