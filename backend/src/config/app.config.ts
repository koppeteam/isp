import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  apiPrefix: process.env.API_PREFIX ?? 'api/v1',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  agentSharedSecret: process.env.AGENT_SHARED_SECRET,
  oltCredentialEncryptionKey: process.env.OLT_CREDENTIAL_ENCRYPTION_KEY,
  initialOrgName: process.env.INITIAL_ORG_NAME,
  initialOrgSlug: process.env.INITIAL_ORG_SLUG,
  initialAdminName: process.env.INITIAL_ADMIN_NAME,
  initialAdminEmail: process.env.INITIAL_ADMIN_EMAIL,
  initialAdminPassword: process.env.INITIAL_ADMIN_PASSWORD,
}));
