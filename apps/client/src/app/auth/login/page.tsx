import A from '@/app/_components/_base/A';
import LoginForm from './_components/LoginForm';
import LoggedInRedirect from './_components/LoggedInRedirect';
import { Metadata } from 'next';

import type { SearchParams } from '@/util/propTypes';
import { getUser } from '@/app/_ctx/user/provider';

export const metadata: Metadata = {
  title: 'Log in',
};

export default async function LoginPage({ searchParams }: SearchParams) {
  // if the user was *already* logged in, redirect asap
  const [{ to }, user] = await Promise.all([searchParams, getUser()]);
  if (user)
    return <LoggedInRedirect to={typeof to === 'string' ? to : undefined} />;

  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="text-center text-lg font-black text-slate-500">
          Welcome back! Log in below.
        </p>

        <LoginForm />

        <div className="t">
          Still need to <A href="register">create your account</A>?
        </div>
      </div>

      {/*  */}
    </>
  );
}
