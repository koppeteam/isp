import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { RealtimeService } from './realtime.service';

@WebSocketGateway({ cors: { origin: true, credentials: true }, namespace: '/realtime' })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly realtime: RealtimeService,
    private readonly jwt: JwtService,
  ) {}

  afterInit(server: Server) {
    this.realtime.bind(server);
  }

  async handleConnection(@ConnectedSocket() client: Socket) {
    const rawToken = client.handshake.auth.token ?? client.handshake.headers.authorization;
    const token = String(rawToken ?? '').replace(/^Bearer\s+/i, '');
    const user = await this.jwt.verifyAsync<RequestUser>(token);
    await client.join(`org:${user.organizationId}`);
    client.data.user = user;
    client.emit('connected', { organizationId: user.organizationId });
  }
}
