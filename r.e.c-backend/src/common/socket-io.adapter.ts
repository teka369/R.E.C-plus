import { IoAdapter } from '@nestjs/platform-socket.io';
import { Logger, type INestApplication } from '@nestjs/common';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

function socketCorsOrigins(): string[] {
  return (
    process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:3001'
  )
    .split(/[\s,]+/)
    .map((o) => o.trim())
    .filter(Boolean);
}

/**
 * Socket.IO's Redis adapter fire-and-forgets publish promises. A lost
 * connection must not cause an unhandled rejection or queue stale realtime
 * events. Keep the interface it uses explicit, and preserve Redis pub/sub.
 */
export function createRecRedisAdapter(pub: Redis, sub: Redis, key?: string) {
  const logger = new Logger('RecSocketRedis');
  const publisher = {
    get status() {
      return pub.status;
    },
    on(event: string, listener: (...args: unknown[]) => void) {
      pub.on(event, listener);
    },
    off(event: string, listener: (...args: unknown[]) => void) {
      pub.off(event, listener);
    },
    send_command(
      command: string,
      args: string[],
      callback: (error: Error | null, result: unknown) => void,
    ) {
      // Redis adapter's standalone serverCount uses this legacy interface.
      void pub.call(command, ...args).then(
        (result) => callback(null, result),
        (error: unknown) =>
          callback(
            error instanceof Error ? error : new Error('Redis no disponible'),
            null,
          ),
      );
    },
    async publish(channel: string, message: string | Buffer) {
      if (pub.status !== 'ready') return 0;
      try {
        return await pub.publish(channel, message);
      } catch {
        logger.warn('Publicación WebSocket remota omitida');
        return 0;
      }
    },
  };
  return createAdapter(publisher, sub, key ? { key } : undefined);
}

/**
 * CORS del motor Socket.io alineado con `CORS_ORIGIN` (mismo origen que HTTP en main.ts).
 * Con Redis adapter multi-instancia si REDIS_URL está configurado.
 */
export class RecSocketIoAdapter extends IoAdapter {
  private readonly redisClients = new Map<Server, [Redis, Redis]>();

  constructor(app: INestApplication) {
    super(app);
  }

  createIOServer(port: number | undefined, options?: ServerOptions) {
    const origins = socketCorsOrigins();
    const serverOptions = {
      ...options,
      cors: {
        origin: origins,
        credentials: true,
      },
    } as ServerOptions;

    const server = super.createIOServer(port, serverOptions);

    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      const pubClient = new Redis(redisUrl, {
        enableOfflineQueue: false,
        autoResendUnfulfilledCommands: false,
        maxRetriesPerRequest: 0,
      });
      // Subscriber must be able to subscribe during startup/reconnect.
      const subClient = new Redis(redisUrl);
      const logger = new Logger('RecSocketRedis');
      for (const client of [pubClient, subClient])
        client.on('error', () => logger.warn('Redis WebSocket no disponible'));
      server.adapter(createRecRedisAdapter(pubClient, subClient));
      this.redisClients.set(server, [pubClient, subClient]);
    }

    return server;
  }

  async close(server: Server) {
    try {
      await super.close(server);
    } finally {
      const clients = this.redisClients.get(server);
      this.redisClients.delete(server);
      if (clients) {
        await Promise.all(
          clients.map(async (client) => {
            if (client.status === 'ready')
              await client.quit().catch(() => client.disconnect());
            else client.disconnect();
          }),
        );
      }
    }
  }
}
