import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RedisAdapter } from '@socket.io/redis-adapter';
import type { DefaultEventsMap, Namespace, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../users/dto/user-role.enum';
import { getRecTokenFromHandshakeCookie } from '../common/ws-handshake.util';
import { isSessionFamilyId } from './session-family.util';
import {
  AccessIdentityService,
  type AccessIdentity,
} from './access-identity.service';

export type SocketActor = AccessIdentity & { expiresAt: number };
export type RecSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  {
    user?: SocketActor;
    requestId?: number;
    room?: string;
  }
>;

// The adapter event is server-to-server only, never a client event.
// Each node validates its *local* recipients rather than exposing socket
// identity snapshots or doing a Redis round-trip for every connected user.
const DELIVERY_EVENT = 'rec:authorized-delivery:v1';
type Delivery = {
  room: string;
  event: string;
  data: unknown;
  recoveryId?: number;
};
type SocketPayload = {
  sub?: number;
  role?: UserRole;
  institutionId?: number | null;
  institutionAuthVersion?: number;
  userAuthVersion?: number;
  sessionFamilyId?: string;
  exp?: number;
  type?: string;
};

@Injectable()
export class SocketAccessService {
  private readonly logger = new Logger(SocketAccessService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly identities: AccessIdentityService,
    private readonly prisma: PrismaService,
  ) {}

  private token(socket: RecSocket): string | null {
    const auth = socket.handshake.auth as { token?: unknown };
    if (typeof auth.token === 'string' && auth.token) return auth.token;
    const header = socket.handshake.headers.authorization;
    if (
      typeof header === 'string' &&
      header.toLowerCase().startsWith('bearer ')
    )
      return header.slice(7).trim();
    const cookie = getRecTokenFromHandshakeCookie(
      socket.handshake.headers.cookie,
    );
    if (cookie) return cookie;
    // Legacy clients only. New browser connections must use auth, not URLs.
    const query = socket.handshake.query.token;
    return typeof query === 'string' ? query : null;
  }

  async authenticate(socket: RecSocket): Promise<SocketActor> {
    const origin = socket.handshake.headers.origin;
    const allowedOrigins = (
      this.config.get<string>('CORS_ORIGIN') ??
      'http://localhost:3000,http://localhost:3001'
    )
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
    // WebSocket upgrades are not protected by HTTP CORS. Native clients
    // without Origin still have to supply a valid token.
    if (origin && !allowedOrigins.includes(origin))
      throw new Error('Origen inválido');
    const token = this.token(socket);
    if (!token) throw new Error('Sesión inválida');
    const payload = await this.jwt.verifyAsync<SocketPayload>(token, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
      issuer: this.config.get<string>('JWT_ISSUER'),
      audience: this.config.get<string>('JWT_AUDIENCE'),
    });
    if (
      !Number.isSafeInteger(payload.sub) ||
      !payload.sub ||
      payload.sub <= 0 ||
      !payload.role ||
      !Object.values(UserRole).includes(payload.role) ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      payload.type === 'refresh' ||
      (payload.sessionFamilyId !== undefined &&
        !isSessionFamilyId(payload.sessionFamilyId))
    )
      throw new Error('Sesión inválida');
    const actor: SocketActor = {
      userId: payload.sub,
      role: payload.role,
      institutionId: payload.institutionId ?? null,
      institutionAuthVersion: payload.institutionAuthVersion,
      userAuthVersion: payload.userAuthVersion,
      sessionFamilyId: payload.sessionFamilyId,
      expiresAt: payload.exp * 1000,
    };
    await this.identities.assertCurrent(actor);
    return actor;
  }

  /** Before accepting the connection; every incoming packet is then checked again. */
  register(
    namespace: Namespace,
    authorize?: (socket: RecSocket, actor: SocketActor) => Promise<void>,
  ) {
    namespace.use((raw, next) => {
      const socket = raw as RecSocket;
      void (async () => {
        const actor = await this.authenticate(socket);
        if (authorize) await authorize(socket, actor);
        socket.data.user = actor;
        socket.use((_packet, proceed) => {
          void this.identities.assertCurrent(actor).then(
            () => proceed(),
            () => {
              socket.disconnect();
              proceed(new Error('Sesión revocada'));
            },
          );
        });
        next();
      })().catch(() => next(new Error('REC_AUTH_REJECTED')));
    });
    namespace.on(DELIVERY_EVENT, (delivery: Delivery) => {
      void this.deliverLocal(namespace, delivery);
    });
  }

  private async deliverLocal(
    namespace: Namespace,
    delivery: Delivery,
  ): Promise<void> {
    try {
      const members = namespace.adapter.rooms.get(delivery.room);
      if (!members?.size) return;
      const sockets = [...members]
        .map((id) => namespace.sockets.get(id) as RecSocket | undefined)
        .filter((s): s is RecSocket => Boolean(s?.connected));
      const identities = sockets.flatMap((socket) =>
        socket.data.user ? [socket.data.user] : [],
      );
      if (!identities.length) return;
      const current = await this.identities.currentIdentities(identities);
      const recovery =
        delivery.recoveryId === undefined
          ? undefined
          : await this.prisma.recoveryRequest.findUnique({
              where: { id: delivery.recoveryId },
              select: {
                studentId: true,
                teacherId: true,
                group: { select: { institutionId: true } },
              },
            });
      for (const socket of sockets) {
        const actor = socket.data.user;
        if (!actor || !current.has(actor) || actor.expiresAt <= Date.now()) {
          socket.disconnect();
          continue;
        }
        if (!socket.connected || !socket.rooms.has(delivery.room)) continue;
        // A teacher/student reassignment must not leave old room subscribers
        // receiving messages. The school scope is rechecked independently.
        if (
          delivery.recoveryId !== undefined &&
          (!recovery ||
            (actor.role !== UserRole.SUPER_ADMIN &&
              (recovery.group.institutionId !== actor.institutionId ||
                (actor.role !== UserRole.SECRETARIA &&
                  !(
                    actor.role === UserRole.PROFESOR &&
                    recovery.teacherId === actor.userId
                  ) &&
                  !(
                    actor.role === UserRole.ESTUDIANTE &&
                    recovery.studentId === actor.userId
                  )))))
        ) {
          await socket.leave(delivery.room);
          continue;
        }
        socket.emit(delivery.event, delivery.data);
      }
    } catch {
      // Realtime notifications are best effort. Never broadcast on an auth/DB
      // failure, and don't turn a committed HTTP mutation into a false failure.
      this.logger.warn(
        'Entrega WebSocket omitida: no se pudo validar destinatarios',
      );
    }
  }

  async deliver(
    namespace: Namespace,
    room: string,
    event: string,
    data: unknown,
    recoveryId?: number,
  ) {
    const delivery: Delivery = { room, event, data, recoveryId };
    // A Redis outage may drop remote notifications, but local deliveries
    // always run through the same PostgreSQL check, never through a fallback
    // broadcast. No cross-node fetchSockets RPC or polling loop.
    if (
      namespace.adapter instanceof RedisAdapter &&
      (namespace.adapter.pubClient as { status?: string }).status === 'ready'
    ) {
      try {
        namespace.serverSideEmit(DELIVERY_EVENT, delivery);
      } catch {
        this.logger.warn('Distribución WebSocket remota no disponible');
      }
    }
    await this.deliverLocal(namespace, delivery);
  }
}
