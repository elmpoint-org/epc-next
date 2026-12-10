import { decodeJwt } from 'jose';
import { unixNow } from '@epc/date-ts';

/** seconds until the token expires, or undefined if it can't be decoded */
export function getTokenSecondsRemaining(jwt: string) {
  try {
    const d = decodeJwt(jwt);
    if (!d.exp) throw 0;
    return d.exp - unixNow();
  } catch (_) {
    return;
  }
}

/** true if the token's exp claim has passed; false if it can't be decoded */
export function isTokenExpired(jwt: string) {
  const remaining = getTokenSecondsRemaining(jwt);
  return remaining !== undefined && remaining <= 0;
}
