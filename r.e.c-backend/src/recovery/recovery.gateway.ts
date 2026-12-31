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
import { HttpException, UsePipes, ValidationPipe } from '@nestjs/common';
import type { Namespace } from 'socket.io';
import { RecoveryService } from './recovery.service';

import {
  SocketAccessService,
  type RecSocket,
} from '../auth/socket-access.service';

type RecoverySocket = RecSocket & {
  data: { requestId?: number; room?: string };
};

@WebSocketGateway({
  namespace: '/recovery',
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
// Deprecated: mantener temporalmente mientras AppGateway se estabiliza.
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: false,
    transform: true,
  }),
)
export class RecoveryGateway
  implements
    OnGatewayInit,
    OnGatewayConnection<RecoverySocket>,
    OnGatewayDisconnect<RecoverySocket>
{
  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly access: SocketAccessService,
    private readonly recoveryService: RecoveryService,
  ) {}

  afterInit(namespace: Namespace) {
    this.access.register(namespace, async (raw, actor) => {
      const client = raw as RecoverySocket;
      const requestId = this.getRequestId(client);
      if (!requestId) throw new Error('Solicitud inválida');
      await this.recoveryService.assertRequestAccess(actor, requestId);
      client.data.requestId = requestId;
      client.data.room = this.recoveryService.buildRecoveryRoom(
        actor.institutionId,
        requestId,
      );
    });
  }

  private getRequestId(client: RecoverySocket): number | null {
    const raw = client.handshake.query?.requestId;
    const requestId =
      typeof raw === 'string'
        ? Number(raw)
        : Array.isArray(raw)
          ? Number(raw[0])
          : NaN;
    return Number.isInteger(requestId) && requestId > 0 ? requestId : null;
  }

  async handleConnection(client: RecoverySocket) {
    if (!client.data.user || !client.data.room) {
      client.disconnect();
      return;
    }
    await client.join(client.data.room);
  }

  handleDisconnect(client: RecoverySocket) {
    const room = client.data.room;
    if (room) {
      void client.leave(room);
    }
  }

  @SubscribeMessage('sendMessage')
  async onSendMessage(
    @ConnectedSocket() client: RecoverySocket,
    @MessageBody() payload: { requestId?: number; body: string },
  ) {
    const actor = client.data.user;
    const requestId = payload.requestId ?? client.data.requestId;
    if (!actor || !requestId) return;

    try {
      const saved = await this.recoveryService.createMessage(actor, requestId, {
        body: payload.body,
      });
      const room = this.recoveryService.buildRecoveryRoom(
        actor.institutionId,
        requestId,
      );
      await this.access.deliver(
        this.server,
        room,
        'newMessage',
        saved,
        requestId,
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
