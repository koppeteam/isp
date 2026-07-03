import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AgentAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const token = request.headers['x-agent-secret'];
    if (token !== this.config.getOrThrow<string>('app.agentSharedSecret')) {
      throw new UnauthorizedException('Invalid agent secret');
    }
    return true;
  }
}
