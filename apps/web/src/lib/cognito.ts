"use client";

import { Amplify } from "aws-amplify";
import { confirmSignIn, fetchAuthSession, getCurrentUser, signIn, signOut } from "aws-amplify/auth";

const region = process.env.NEXT_PUBLIC_AWS_REGION;
const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID;
const userPoolClientId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID;

if (!region || !userPoolId || !userPoolClientId) throw new Error("Cognito frontend configuration is incomplete");

Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId } } });

export { confirmSignIn, getCurrentUser, signIn, signOut };

export async function getAccessToken(): Promise<string | null> {
  const session = await fetchAuthSession();
  return session.tokens?.accessToken?.toString() ?? null;
}
