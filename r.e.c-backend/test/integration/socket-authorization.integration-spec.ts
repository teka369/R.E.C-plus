import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { io, type Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import { createServer } from 'node:http';
import Redis from 'ioredis';
import { createRecRedisAdapter } from '../../src/common/socket-io.adapter';
import { assertDisposableRedisUrl } from '../helpers/disposable-redis';
import { SocketAccessService } from '../../src/auth/socket-access.service';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../../src/app.module';
import { RecoveryGateway } from '../../src/recovery/recovery.gateway';
import { AppGatewayService } from '../../src/gateway/app-gateway.service';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';

const password = 'Test1234!';
const hash = bcrypt.hashSync(password, 10);
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Socket.IO authorization (real transport)', () => {
  let app: INestApplication<App>;
  let baseURL: string;
  const clients: Socket[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ forceCloseConnections: true });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.listen(0, '127.0.0.1');
    baseURL = await app.getUrl();
  });

  afterEach(() => {
    for (const socket of clients.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function fixture() {
    const school = await prisma.institution.create({
      data: {
        nombre: 'Colegio A',
        slug: 'socket-school-a',
        freeMessagingEnabled: true,
      },
    });
    const other = await prisma.institution.create({
      data: { nombre: 'Colegio B', slug: 'socket-school-b' },
    });
    const secretary = await prisma.user.create({
      data: {
        institutionId: school.id,
        nombres: 'Secretaria',
        apellidos: 'A',
        email: 'socket-secretary@test.edu',
        password: hash,
        role: 'SECRETARIA',
      },
    });
    const teacher = await prisma.user.create({
      data: {
        institutionId: school.id,
        nombres: 'Docente',
        apellidos: 'A',
        email: 'socket-teacher@test.edu',
        password: hash,
        role: 'PROFESOR',
      },
    });
    const student = await prisma.user.create({
      data: {
        institutionId: school.id,
        nombres: 'Estudiante',
        apellidos: 'A',
        email: 'socket-student@test.edu',
        password: hash,
        role: 'ESTUDIANTE',
      },
    });
    const otherUser = await prisma.user.create({
      data: {
        institutionId: other.id,
        nombres: 'Secretaria',
        apellidos: 'B',
        email: 'socket-other@test.edu',
        password: hash,
        role: 'SECRETARIA',
      },
    });
    const admin = await prisma.user.create({
      data: {
        nombres: 'Super',
        apellidos: 'Admin',
        email: 'socket-admin@test.edu',
        password: hash,
        role: 'SUPER_ADMIN',
      },
    });
    const grade = await prisma.grade.create({
      data: { institutionId: school.id, nombre: '10' },
    });
    const group = await prisma.group.create({
      data: { institutionId: school.id, gradeId: grade.id, nombre: '10A' },
    });
    const subject = await prisma.subject.create({
      data: { institutionId: school.id, nombre: 'Matemáticas' },
    });
    const recovery = await prisma.recoveryRequest.create({
      data: {
        studentId: student.id,
        teacherId: teacher.id,
        groupId: group.id,
        subjectId: subject.id,
        reason: 'Sintética',
        type: 'RECOVERY',
      },
    });
    return {
      school,
      other,
      secretary,
      teacher,
      student,
      otherUser,
      admin,
      recovery,
    };
  }

  async function login(email: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect(response.status).toBe(201);
    return response.body.access_token as string;
  }

  async function setActive(publicId: string, token: string, activa: boolean) {
    const response = await request(app.getHttpServer())
      .patch(`/institutions/${publicId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ activa });
    expect(response.status).toBe(200);
  }

  async function open(
    token: string,
    namespace = '/app',
    requestId?: number,
    url = baseURL,
    origin?: string,
  ) {
    const socket = io(url + namespace, {
      forceNew: true,
      transports: ['websocket'],
      reconnection: false,
      autoConnect: false,
      auth: { token },
      extraHeaders: origin ? { Origin: origin } : undefined,
      query: requestId ? { requestId: String(requestId) } : undefined,
    });
    clients.push(socket);
    const accepted = await new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('handshake timeout')),
        4000,
      );
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve(true);
      });
      socket.once('connect_error', () => {
        clearTimeout(timer);
        resolve(false);
      });
      socket.connect();
    });
    await delay(75);
    return { socket, accepted };
  }

  it('T-012 uses the same school policy for REST and both live namespaces', async () => {
    const f = await fixture();
    const [token, foreignToken, teacherToken] = await Promise.all([
      login(f.secretary.email),
      login(f.otherUser.email),
      login(f.teacher.email),
    ]);
    const call = (path: string, auth = token) =>
      request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer ' + auth);
    const post = (path: string, body: object, auth = token) =>
      request(app.getHttpServer())
        .post(path)
        .set('Authorization', 'Bearer ' + auth)
        .send(body);
    const capability = '/communication/messages/capability';
    const history = `/recovery/requests/${f.recovery.id}/messages`;
    expect((await call(capability)).body).toEqual({
      freeMessagingEnabled: true,
    });
    expect((await call(capability, foreignToken)).body).toEqual({
      freeMessagingEnabled: false,
    });
    expect((await call(capability)).headers['cache-control']).toContain(
      'no-store',
    );
    expect(
      (
        await post('/communication/messages', {
          recipientId: f.otherUser.id,
          content: 'cruce',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await post(
          '/communication/messages',
          { recipientId: f.otherUser.id, content: 'cerrado' },
          foreignToken,
        )
      ).status,
    ).toBe(403);
    const direct = await post('/communication/messages', {
      recipientId: f.teacher.id,
      content: 'histórico directo',
    });
    expect(direct.status).toBe(201);
    const previous = await post(history, { body: 'histórico recuperación' });
    expect(previous.status).toBe(201);
    const general = await open(token);
    const legacy = await open(token, '/recovery', f.recovery.id);
    const listener = await open(teacherToken, '/recovery', f.recovery.id);
    expect([general.accepted, legacy.accepted, listener.accepted]).toEqual([
      true,
      true,
      true,
    ]);
    const received = jest.fn();
    listener.socket.on('newMessage', received);

    // Change the actual institution row while both clients remain connected.
    // No API allows users to set the flag; this is a disposable DB fixture.
    await prisma.institution.update({
      where: { id: f.school.id },
      data: { freeMessagingEnabled: false },
    });
    const notificationsBefore = await prisma.notification.count({
      where: { userId: { in: [f.student.id, f.teacher.id, f.secretary.id] } },
    });
    expect((await call(capability)).body).toEqual({
      freeMessagingEnabled: false,
    });
    expect(
      (
        await post('/communication/messages', {
          recipientId: f.teacher.id,
          content: 'bloqueado',
        })
      ).status,
    ).toBe(403);
    expect((await post(history, { body: 'bloqueado REST' })).status).toBe(403);
    for (const [client, event] of [
      [general.socket, 'sendRecoveryMessage'],
      [legacy.socket, 'sendMessage'],
    ] as const) {
      const ack = await client.timeout(3000).emitWithAck(event, {
        requestId: f.recovery.id,
        body: 'bloqueado socket',
      });
      expect(ack).toMatchObject({
        error: expect.stringContaining('mensajería libre'),
      });
    }
    await delay(150);
    expect(received).not.toHaveBeenCalled();
    expect(
      await prisma.notification.count({
        where: { userId: { in: [f.student.id, f.teacher.id, f.secretary.id] } },
      }),
    ).toBe(notificationsBefore);
    expect(
      await prisma.recoveryMessage.count({
        where: { requestId: f.recovery.id },
      }),
    ).toBe(1);
    expect(
      await prisma.message.count({ where: { senderId: f.secretary.id } }),
    ).toBe(1);
    expect((await call(history)).body).toEqual([
      expect.objectContaining({ id: previous.body.id }),
    ]);
    expect(
      (await call('/communication/messages/inbox', teacherToken)).body.data,
    ).toEqual([expect.objectContaining({ id: direct.body.id })]);
    expect(
      (
        await post(
          '/communication/messages/read',
          { messageId: direct.body.id },
          teacherToken,
        )
      ).status,
    ).toBe(201);
  });

  it('rejects old institutional JWTs in both namespaces after reactivation', async () => {
    const f = await fixture();
    const old = await login(f.secretary.email);
    const admin = await login(f.admin.email);
    await setActive(f.school.publicId, admin, false);
    await setActive(f.school.publicId, admin, true);
    const attempts = await Promise.all([
      open(old),
      open(old, '/recovery', f.recovery.id),
    ]);
    expect(attempts.map((x) => x.accepted)).toEqual([false, false]);
    const fresh = await login(f.secretary.email);
    expect((await open(fresh)).accepted).toBe(true);
    expect((await open(fresh, '/recovery', f.recovery.id)).accepted).toBe(true);
  });

  it('P0 logout revokes existing app/recovery sockets but preserves another family of the same user', async () => {
    const f = await fixture();
    const postLogin = () =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: f.secretary.email, password });
    const first = await postLogin();
    const other = await postLogin();
    expect([first.status, other.status]).toEqual([201, 201]);
    const a = await open(first.body.access_token);
    const chat = await open(
      first.body.access_token,
      '/recovery',
      f.recovery.id,
    );
    const b = await open(other.body.access_token);
    expect([a.accepted, chat.accepted, b.accepted]).toEqual([true, true, true]);
    const aEvent = jest.fn(),
      bEvent = jest.fn();
    a.socket.on('notification:new', aEvent);
    b.socket.on('notification:new', bEvent);
    const gateway = app.get(AppGatewayService);
    await gateway.emitToUser(f.secretary.id, 'notification:new', {
      title: 'before',
    });
    await delay(150);
    expect([aEvent.mock.calls.length, bEvent.mock.calls.length]).toEqual([
      1, 1,
    ]);
    aEvent.mockClear();
    bEvent.mockClear();
    const revoked = await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refresh_token: first.body.refresh_token });
    expect(revoked.status).toBe(201);
    chat.socket.emit('sendMessage', {
      requestId: f.recovery.id,
      body: 'stale logout',
    });
    await gateway.emitToUser(f.secretary.id, 'notification:new', {
      title: 'after',
    });
    await delay(300);
    expect(aEvent).not.toHaveBeenCalled();
    expect(bEvent).toHaveBeenCalledTimes(1);
    expect(a.socket.connected).toBe(false);
    expect(chat.socket.connected).toBe(false);
    expect(b.socket.connected).toBe(true);
    expect(
      await prisma.recoveryMessage.count({
        where: { requestId: f.recovery.id },
      }),
    ).toBe(0);
    expect((await open(first.body.access_token)).accepted).toBe(false);
  });

  it('rejects matching legacy JWTs for invalid role/school identities', async () => {
    const f = await fixture();
    const admin = await login(f.admin.email);
    expect((await open(admin)).accepted).toBe(true);
    await prisma.user.update({
      where: { id: f.admin.id },
      data: { institutionId: f.school.id },
    });
    await prisma.user.update({
      where: { id: f.teacher.id },
      data: { institutionId: null },
    });
    const jwt = app.get(JwtService);
    for (const [account, scope] of [
      [f.admin, f.school.id],
      [f.teacher, null],
    ] as const) {
      const token = await jwt.signAsync(
        {
          sub: account.id,
          role: account.role,
          email: account.email,
          institutionId: scope,
          userAuthVersion: account.authVersion,
          institutionAuthVersion: scope ? f.school.authVersion : undefined,
        },
        { issuer: process.env.JWT_ISSUER, audience: process.env.JWT_AUDIENCE },
      );
      expect((await open(token)).accepted).toBe(false);
    }
    expect((await open(await login(f.secretary.email))).accepted).toBe(true);
  });

  it('rejects signed tokens with wrong issuer or audience', async () => {
    const f = await fixture();
    const jwt = app.get(JwtService);
    const wrong = await jwt.signAsync(
      {
        sub: f.secretary.id,
        role: 'SECRETARIA',
        email: f.secretary.email,
        institutionId: f.school.id,
      },
      { issuer: 'wrong', audience: process.env.JWT_AUDIENCE },
    );
    expect((await open(wrong)).accepted).toBe(false);
  });

  it('rejects cross-origin WebSocket upgrades even with a valid JWT', async () => {
    const f = await fixture();
    const token = await login(f.secretary.email);
    expect(
      (
        await open(
          token,
          '/app',
          undefined,
          baseURL,
          'https://untrusted.invalid',
        )
      ).accepted,
    ).toBe(false);
    expect((await open(token)).accepted).toBe(true);
  });

  it('does not deliver user or tenant notifications to already-connected revoked actors', async () => {
    const f = await fixture();
    const a = await open(await login(f.secretary.email));
    const b = await open(await login(f.otherUser.email));
    expect(a.accepted && b.accepted).toBe(true);
    const aEvent = jest.fn(),
      bEvent = jest.fn();
    a.socket.on('notification:new', aEvent);
    b.socket.on('notification:new', bEvent);
    const gateway = app.get(AppGatewayService);
    await gateway.emitToUser(f.secretary.id, 'notification:new', {
      title: 'before',
    });
    await gateway.emitToTenant(f.other.id, 'notification:new', {
      title: 'other before',
    });
    await delay(200);
    expect(aEvent).toHaveBeenCalledTimes(1);
    expect(bEvent).toHaveBeenCalledTimes(1);
    aEvent.mockClear();
    bEvent.mockClear();
    const admin = await login(f.admin.email);
    await setActive(f.school.publicId, admin, false);
    await setActive(f.school.publicId, admin, true);
    await gateway.emitToUser(f.secretary.id, 'notification:new', {
      title: 'private',
    });
    await gateway.emitToTenant(f.school.id, 'notification:new', {
      title: 'tenant',
    });
    await gateway.emitToTenant(f.other.id, 'notification:new', {
      title: 'other after',
    });
    await delay(200);
    expect(aEvent).not.toHaveBeenCalled();
    expect(bEvent).toHaveBeenCalledTimes(1);
    expect(a.socket.connected).toBe(false);
  });

  it('denies recovery messages from already-connected stale roles or epochs', async () => {
    const f = await fixture();
    const old = await login(f.secretary.email);
    const a = await open(old);
    const b = await open(old, '/recovery', f.recovery.id);
    expect(a.accepted && b.accepted).toBe(true);
    const admin = await login(f.admin.email);
    await setActive(f.school.publicId, admin, false);
    await setActive(f.school.publicId, admin, true);
    a.socket.emit('sendRecoveryMessage', {
      requestId: f.recovery.id,
      body: 'stale app',
    });
    b.socket.emit('sendMessage', {
      requestId: f.recovery.id,
      body: 'stale recovery',
    });
    await delay(350);
    expect(
      await prisma.recoveryMessage.count({
        where: { requestId: f.recovery.id },
      }),
    ).toBe(0);
    expect(a.socket.connected).toBe(false);
    expect(b.socket.connected).toBe(false);
  });

  it('rejects detached users and expires an already-connected JWT before delivery', async () => {
    const f = await fixture();
    const jwt = app.get(JwtService);
    const short = await jwt.signAsync(
      {
        sub: f.secretary.id,
        role: 'SECRETARIA',
        email: f.secretary.email,
        institutionId: f.school.id,
      },
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        expiresIn: '2s',
      },
    );
    const a = await open(short);
    expect(a.accepted).toBe(true);
    const event = jest.fn();
    a.socket.on('notification:new', event);
    await delay(2100);
    await app
      .get(AppGatewayService)
      .emitToUser(f.secretary.id, 'notification:new', { title: 'expired' });
    await delay(200);
    expect(event).not.toHaveBeenCalled();
    const old = await login(f.secretary.email);
    await prisma.user.update({
      where: { id: f.secretary.id },
      data: { institutionId: null },
    });
    expect((await open(old)).accepted).toBe(false);
  });
  it('removes an old recovery participant from its room after reassignment', async () => {
    const f = await fixture();
    const receiver = await open(
      await login(f.teacher.email),
      '/recovery',
      f.recovery.id,
    );
    const secretary = await open(
      await login(f.secretary.email),
      '/recovery',
      f.recovery.id,
    );
    expect(receiver.accepted && secretary.accepted).toBe(true);
    const received = jest.fn();
    receiver.socket.on('newMessage', received);
    const replacement = await prisma.user.create({
      data: {
        institutionId: f.school.id,
        nombres: 'Otro',
        apellidos: 'Docente',
        email: 'replacement@test.edu',
        password: hash,
        role: 'PROFESOR',
      },
    });
    await prisma.recoveryRequest.update({
      where: { id: f.recovery.id },
      data: { teacherId: replacement.id },
    });
    const message = await secretary.socket
      .timeout(3000)
      .emitWithAck('sendMessage', {
        requestId: f.recovery.id,
        body: 'nuevo destinatario',
      });
    expect(message).toMatchObject({ body: 'nuevo destinatario' });
    await delay(150);
    expect(received).not.toHaveBeenCalled();
  });

  it('P0 boundary platform cannot join recovery chat and corrupt relation revokes delivery', async () => {
    const f = await fixture();
    const admin = await open(
      await login(f.admin.email),
      '/recovery',
      f.recovery.id,
    );
    const teacher = await open(
      await login(f.teacher.email),
      '/recovery',
      f.recovery.id,
    );
    const secretary = await open(
      await login(f.secretary.email),
      '/recovery',
      f.recovery.id,
    );
    expect([teacher.accepted, secretary.accepted]).toEqual([true, true]);
    const seen = jest.fn();
    teacher.socket.on('newMessage', seen);
    const sent = await secretary.socket
      .timeout(3000)
      .emitWithAck('sendMessage', {
        requestId: f.recovery.id,
        body: 'Mensaje válido',
      });
    expect(sent).toMatchObject({ body: 'Mensaje válido' });
    await delay(150);
    expect(seen).toHaveBeenCalledTimes(1);
    seen.mockClear();
    // Simulate an old inconsistent foreign relation, not a permitted API write.
    const foreign = await prisma.subject.create({
      data: { institutionId: f.other.id, nombre: 'Materia ajena' },
    });
    await prisma.recoveryRequest.update({
      where: { id: f.recovery.id },
      data: { subjectId: foreign.id },
    });
    const fresh = await open(
      await login(f.teacher.email),
      '/recovery',
      f.recovery.id,
    );
    const ns = app.get(RecoveryGateway).server;
    await app
      .get(SocketAccessService)
      .deliver(
        ns,
        `recovery-${f.school.id}-${f.recovery.id}`,
        'newMessage',
        { body: 'No divulgar' },
        f.recovery.id,
      );
    await delay(150);
    expect([admin.accepted, fresh.accepted, seen.mock.calls.length]).toEqual([
      false,
      false,
      0,
    ]);
  });

  // CI runs this against its Redis service; local runs explicitly enable
  // it only with a disposable loopback Redis. No remote Redis is permitted.
  if (process.env.SOCKET_REDIS_TEST === '1') {
    it('validates local recipients on two Redis-connected nodes and during publisher loss', async () => {
      const value = assertDisposableRedisUrl(process.env.REDIS_URL);
      const f = await fixture();
      const access = app.get(SocketAccessService);
      const servers: Server[] = [];
      const connections: Redis[] = [];
      const makeNode = async () => {
        const http = createServer();
        const pub = new Redis(value, {
          lazyConnect: true,
          enableOfflineQueue: false,
          autoResendUnfulfilledCommands: false,
          maxRetriesPerRequest: 0,
        });
        const sub = new Redis(value, { lazyConnect: true });
        connections.push(pub, sub);
        await Promise.all([pub.connect(), sub.connect()]);
        const server = new Server(http, {
          adapter: createRecRedisAdapter(pub, sub, 'rec-socket-qa'),
        });
        servers.push(server);
        const ns = server.of('/app');
        access.register(ns);
        ns.on('connection', (socket) => {
          const actor = socket.data.user as {
            userId: number;
            institutionId: number;
          };
          void socket.join([
            `user-${actor.userId}`,
            `tenant-${actor.institutionId}`,
          ]);
        });
        await new Promise<void>((resolve) =>
          http.listen(0, '127.0.0.1', resolve),
        );
        const address = http.address();
        if (!address || typeof address === 'string')
          throw new Error('Sin puerto de prueba');
        return { ns, pub, url: `http://127.0.0.1:${address.port}` };
      };
      try {
        const a = await makeNode(),
          b = await makeNode();
        const old = await login(f.secretary.email);
        const local = await open(old, '/app', undefined, a.url);
        const remote = await open(old, '/app', undefined, b.url);
        const other = await open(
          await login(f.otherUser.email),
          '/app',
          undefined,
          b.url,
        );
        expect(local.accepted && remote.accepted && other.accepted).toBe(true);
        const localEvents = jest.fn(),
          remoteEvents = jest.fn(),
          otherEvents = jest.fn();
        local.socket.on('notification:new', localEvents);
        remote.socket.on('notification:new', remoteEvents);
        other.socket.on('notification:new', otherEvents);
        await access.deliver(
          a.ns,
          `tenant-${f.school.id}`,
          'notification:new',
          { title: 'both' },
        );
        await delay(300);
        expect(localEvents).toHaveBeenCalledTimes(1);
        expect(remoteEvents).toHaveBeenCalledTimes(1);
        expect(otherEvents).not.toHaveBeenCalled();
        localEvents.mockClear();
        remoteEvents.mockClear();
        const admin = await login(f.admin.email);
        await setActive(f.school.publicId, admin, false);
        await setActive(f.school.publicId, admin, true);
        await access.deliver(
          a.ns,
          `tenant-${f.school.id}`,
          'notification:new',
          { title: 'revoked' },
        );
        await delay(350);
        expect(localEvents).not.toHaveBeenCalled();
        expect(remoteEvents).not.toHaveBeenCalled();
        expect(local.socket.connected || remote.socket.connected).toBe(false);
        const fresh = await open(
          await login(f.secretary.email),
          '/app',
          undefined,
          a.url,
        );
        const freshEvents = jest.fn();
        fresh.socket.on('notification:new', freshEvents);
        expect(fresh.accepted).toBe(true);
        a.pub.disconnect();
        await access.deliver(
          a.ns,
          `user-${f.secretary.id}`,
          'notification:new',
          { title: 'local only' },
        );
        await delay(200);
        expect(freshEvents).toHaveBeenCalledTimes(1);
        expect(otherEvents).not.toHaveBeenCalled();
      } finally {
        for (const socket of clients.splice(0)) socket.disconnect();
        for (const server of servers) await server.close();
        for (const conn of connections) {
          if (conn.status === 'ready')
            await conn.quit().catch(() => conn.disconnect());
          else conn.disconnect();
        }
      }
    });
  }
});
