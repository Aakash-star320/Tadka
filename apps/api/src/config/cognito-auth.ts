import { z } from "zod";

const cognitoAuthConfigSchema = z.object({
  COGNITO_REGION: z.string().trim().min(1),
  COGNITO_USER_POOL_ID: z.string().trim().min(1),
  COGNITO_APP_CLIENT_ID: z.string().trim().min(1),
});

export interface CognitoAuthConfig {
  region: string;
  userPoolId: string;
  appClientId: string;
}

export function readCognitoAuthConfig(environment: NodeJS.ProcessEnv): CognitoAuthConfig {
  const parsed = cognitoAuthConfigSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid Cognito authentication configuration: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  return {
    region: parsed.data.COGNITO_REGION,
    userPoolId: parsed.data.COGNITO_USER_POOL_ID,
    appClientId: parsed.data.COGNITO_APP_CLIENT_ID,
  };
}
