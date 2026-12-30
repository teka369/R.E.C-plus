import { HealthController } from '../../../src/health/health.controller';

describe('HealthController', () => {
  let controller: HealthController;
  let prisma: Record<string, jest.Mock>;

  beforeEach(() => {
    prisma = { $queryRaw: jest.fn() };
    controller = new HealthController(prisma as any);
  });

  describe('check', () => {
    it('returns ok when DB responds quickly', async () => {
      prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
      const result = await controller.check();
      expect(result.status).toBe('ok');
      expect(result.services.database.status).toBe('ok');
      expect(result.services.database.latency).toBeDefined();
      expect(result.timestamp).toBeDefined();
      expect(result.uptime).toBeGreaterThan(0);
    });

    it('returns down when DB throws', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('Connection refused'));
      const result = await controller.check();
      expect(result.status).toBe('down');
      expect(result.services.database.status).toBe('down');
      expect(result.services.database.latency).toBeUndefined();
    });
  });

  describe('ready', () => {
    it('returns ready when the database responds', async () => {
      prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
      const result = await controller.ready();
      expect(result.ready).toBe(true);
      expect(result.services.database.status).not.toBe('down');
    });

    it('reports degraded readiness when the database is slow', async () => {
      const clock = jest.spyOn(Date, 'now').mockReturnValueOnce(1000);
      try {
        prisma.$queryRaw.mockImplementation(() => {
          clock.mockReturnValueOnce(1150);
          return Promise.resolve([{ '?column?': 1 }]);
        });
        const result = await controller.ready();
        expect(result).toMatchObject({
          ready: true,
          status: 'degraded',
          services: { database: { status: 'degraded', latency: 150 } },
        });
      } finally {
        clock.mockRestore();
      }
    });

    it('throws HTTP 503 with ready false when the database fails', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('Connection refused'));
      await expect(controller.ready()).rejects.toMatchObject({
        status: 503,
        response: { ready: false, status: 'down' },
      });
    });
  });

  describe('metrics', () => {
    it('returns memory and rounded cpu percent without process fingerprint fields', () => {
      const result = controller.metrics();
      expect(result.memory).toBeDefined();
      expect(result.memory.rss).toContain('MB');
      expect(result.memory.heapTotal).toContain('MB');
      expect(result.uptime).toBeGreaterThan(0);
      expect(result.cpu).toBeDefined();
      expect(result.cpu.percent).toBeGreaterThanOrEqual(0);
      expect(result.cpu.percent).toBeLessThanOrEqual(100);
      expect(result).not.toHaveProperty('pid');
      expect(result).not.toHaveProperty('nodeVersion');
      expect(result).not.toHaveProperty('platform');
    });
  });
});
