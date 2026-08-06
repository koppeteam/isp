import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RequestUser } from '../interfaces/request-user.interface';
import { devOrganizationId } from '../dev-org';

const defaultDevUser: RequestUser = {
  sub: 'local-dev',
  organizationId: 'local-org',
  email: 'dev@local',
  roles: ['Owner'],
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function resolveOrganizationId(value: string): string {
  if (isUuid(value)) return value;
  return devOrganizationId ?? value;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestUser => {
  const request = ctx.switchToHttp().getRequest();
  const user = request?.user as Partial<RequestUser> | undefined;

  if (!user) {
    return {
      ...defaultDevUser,
      organizationId: resolveOrganizationId(defaultDevUser.organizationId),
    };
  }

  return {
    sub: user.sub ?? defaultDevUser.sub,
    organizationId: resolveOrganizationId(user.organizationId ?? defaultDevUser.organizationId),
    email: user.email ?? defaultDevUser.email,
    roles: user.roles ?? defaultDevUser.roles,
  };
});
