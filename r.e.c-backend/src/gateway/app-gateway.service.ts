import { Injectable } from '@nestjs/common';
import type { Namespace } from 'socket.io';
import { SocketAccessService } from '../auth/socket-access.service';

@Injectable()
export class AppGatewayService {
  private server: Namespace | null = null;

  constructor(private readonly access: SocketAccessService) {}

  setServer(server: Namespace) {
    this.server = server;
  }

  async emitToUser(userId: number, event: string, data: unknown) {
    if (!this.server || !Number.isInteger(userId) || userId <= 0) return;
    await this.access.deliver(this.server, `user-${userId}`, event, data);
  }

  async emitToTenant(
    institutionId: number | null | undefined,
    event: string,
    data: unknown,
  ) {
    if (
      !this.server ||
      institutionId == null ||
      !Number.isInteger(institutionId) ||
      institutionId <= 0
    )
      return;
    await this.access.deliver(
      this.server,
      `tenant-${institutionId}`,
      event,
      data,
    );
  }
}
