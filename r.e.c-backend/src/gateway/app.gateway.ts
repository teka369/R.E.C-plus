import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  HttpException,
  Inject,
  UsePipes,
  ValidationPipe,
  forwardRef,
} from '@nestjs/common';
import type { Namespace } from 'socket.io';
import { RecoveryService } from '../recovery/recovery.service';
import { AppGatewayService } from './app-gateway.service';
import {
  SocketAccessService,
  type RecSocket,
  type SocketActor,
} from '../auth/socket-access.service';

@WebSocketGateway({
  namespace: '/app',
  cors: {
    origin: (
      process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:3001'
    )
      .split(/[\s,]+/)
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  },
})
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: false,
    transform: true,
  }),
)
export class AppGateway
  implements
    OnGatewayInit,
    OnGatewayConnection<RecSocket>,
    OnGatewayDisconnect<RecSocket>
{
  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly access: SocketAccessService,
    @Inject(forwardRef(() => RecoveryService))
    private readonly recoveryService: RecoveryService,
    private readonly appGatewayService: AppGatewayService,
  ) {}

  afterInit(namespace: Namespace) {
    this.access.register(namespace);
    this.appGatewayService.setServer(namespace);
  }

  private getRecoveryRoom(actor: SocketActor, requestId: number) {
    return this.recoveryService.buildRecoveryRoom(
      actor.institutionId,
      requestId,
    );
  }

  async handleConnection(client: RecSocket) {
    const actor = client.data.user;
    if (!actor) {
      client.disconnect();
      return;
    }
    await client.join(`tenant-${actor.institutionId ?? 'global'}`);
    await client.join(`user-${actor.userId}`);
  }

  handleDisconnect() {
    // Socket.IO libera rooms al desconectar; no cleanup adicional requerido.
  }

  @SubscribeMessage('joinRecovery')
  async onJoinRecovery(
    @ConnectedSocket() client: RecSocket,
    @MessageBody() payload: { requestId: number },
  ) {
    const actor = client.data.user;
    if (!actor || !payload?.requestId) return;
    await this.recoveryService.assertRequestAccess(actor, payload.requestId);
    await client.join(this.getRecoveryRoom(actor, payload.requestId));
  }

  @SubscribeMessage('leaveRecovery')
  async onLeaveRecovery(
    @ConnectedSocket() client: RecSocket,
    @MessageBody() payload: { requestId: number },
  ) {
    const actor = client.data.user;
    if (!actor || !payload?.requestId) return;
    await client.leave(this.getRecoveryRoom(actor, payload.requestId));
  }

  @SubscribeMessage('sendRecoveryMessage')
  async onSendRecoveryMessage(
    @ConnectedSocket() client: RecSocket,
    @MessageBody() payload: { requestId: number; body: string },
  ) {
    const actor = client.data.user;
    if (!actor || !payload?.requestId) return;

    try {
      const saved = await this.recoveryService.createMessage(
        actor,
        payload.requestId,
        {
          body: payload.body,
        },
      );
      const room = this.getRecoveryRoom(actor, payload.requestId);
      await this.access.deliver(
        this.server,
        room,
        'recovery:newMessage',
        saved,
        payload.requestId,
      );
      return saved;
    } catch (error) {
      // Preserve the successful message ACK contract. Expected domain errors
      // also get an acknowledgement, so a client never clears an unsent draft.
      if (error instanceof HttpException && error.getStatus() < 500)
        return { error: error.message };
      throw error;
    }
  }
}
