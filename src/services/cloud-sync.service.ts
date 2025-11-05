import axios, { AxiosInstance } from 'axios';
import { prisma } from '../server';

/**
 * Cloud Sync Service
 * Handles bidirectional sync between CSU and cloud backend
 */
export class CloudSyncService {
  private client: AxiosInstance;
  private isEnabled: boolean;
  private syncInterval: number;
  private intervalId?: NodeJS.Timeout;

  constructor() {
    this.isEnabled = process.env.CLOUD_SYNC_ENABLED === 'true';
    this.syncInterval = parseInt(process.env.CLOUD_SYNC_INTERVAL || '300') * 1000; // Convert to ms

    this.client = axios.create({
      baseURL: process.env.CLOUD_ENDPOINT,
      headers: {
        'Authorization': `Bearer ${process.env.CLOUD_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  /**
   * Start automatic cloud sync
   */
  start() {
    if (!this.isEnabled) {
      console.log('[Cloud Sync] Cloud sync is disabled');
      return;
    }

    console.log(`[Cloud Sync] Starting automatic sync (interval: ${this.syncInterval / 1000}s)`);

    this.intervalId = setInterval(() => {
      this.syncToCloud().catch(error => {
        console.error('[Cloud Sync] Auto sync error:', error);
      });
    }, this.syncInterval);

    // Run initial sync
    this.syncToCloud().catch(error => {
      console.error('[Cloud Sync] Initial sync error:', error);
    });
  }

  /**
   * Stop automatic cloud sync
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      console.log('[Cloud Sync] Automatic sync stopped');
    }
  }

  /**
   * Sync CSU data to cloud
   */
  async syncToCloud() {
    console.log('[Cloud Sync] Starting sync to cloud...');

    try {
      // Get branch config
      const branch = await prisma.branch.findFirst();
      if (!branch || !branch.cloudSyncEnabled) {
        console.log('[Cloud Sync] Cloud sync not enabled for branch');
        return;
      }

      // Get pending sync logs for cloud
      const pendingSyncs = await prisma.syncLog.findMany({
        where: {
          direction: 'CSU_TO_CLOUD',
          status: 'PENDING',
        },
        orderBy: {
          startedAt: 'asc',
        },
        take: 50,
      });

      console.log(`[Cloud Sync] Found ${pendingSyncs.length} pending syncs`);

      for (const sync of pendingSyncs) {
        try {
          await this.pushToCloud(sync);

          await prisma.syncLog.update({
            where: { id: sync.id },
            data: {
              status: 'COMPLETED',
              completedAt: new Date(),
            },
          });

          console.log(`[Cloud Sync] Synced ${sync.entityType} ${sync.entityId}`);
        } catch (error: any) {
          console.error(`[Cloud Sync] Failed to sync ${sync.id}:`, error.message);

          await prisma.syncLog.update({
            where: { id: sync.id },
            data: {
              status: 'FAILED',
              errorMessage: error.message,
              attemptCount: { increment: 1 },
            },
          });
        }
      }

      // Update branch last sync time
      await prisma.branch.update({
        where: { id: branch.id },
        data: {
          lastCloudSync: new Date(),
        },
      });

      console.log('[Cloud Sync] Sync to cloud completed');
    } catch (error) {
      console.error('[Cloud Sync] Sync to cloud failed:', error);
      throw error;
    }
  }

  /**
   * Push a single entity to cloud
   */
  private async pushToCloud(syncLog: any) {
    const { entityType, entityId, operation, data } = syncLog;

    const endpoint = this.getCloudEndpoint(entityType);
    const parsedData = JSON.parse(data);

    switch (operation) {
      case 'CREATE':
        await this.client.post(endpoint, parsedData);
        break;

      case 'UPDATE':
        await this.client.patch(`${endpoint}/${entityId}`, parsedData);
        break;

      case 'DELETE':
        await this.client.delete(`${endpoint}/${entityId}`);
        break;

      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  /**
   * Pull updates from cloud
   */
  async pullFromCloud() {
    console.log('[Cloud Sync] Pulling updates from cloud...');

    try {
      const branch = await prisma.branch.findFirst();
      if (!branch || !branch.cloudSyncEnabled) {
        return;
      }

      // Request pending updates from cloud for this branch
      const response = await this.client.get(`/sync/pending`, {
        params: {
          branchCode: branch.branchCode,
          lastSync: branch.lastCloudSync?.toISOString(),
        },
      });

      const updates = response.data.value || [];
      console.log(`[Cloud Sync] Received ${updates.length} updates from cloud`);

      for (const update of updates) {
        await this.applyCloudUpdate(update);
      }

      console.log('[Cloud Sync] Pull from cloud completed');
    } catch (error) {
      console.error('[Cloud Sync] Pull from cloud failed:', error);
      throw error;
    }
  }

  /**
   * Apply an update from cloud to CSU
   */
  private async applyCloudUpdate(update: any) {
    const { entityType, entityId, operation, data } = update;

    // Create sync log
    const syncLog = await prisma.syncLog.create({
      data: {
        terminalId: '', // Cloud updates don't have terminal ID
        direction: 'CLOUD_TO_CSU',
        entityType,
        entityId,
        operation,
        data: JSON.stringify(data),
        status: 'PROCESSING',
      },
    });

    try {
      // Apply the update to CSU database
      await this.applyEntityOperation(entityType, entityId, operation, data);

      // Mark as completed
      await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });

      // Broadcast to all terminals
      const terminals = await prisma.terminal.findMany({
        where: { isActive: true },
      });

      await Promise.all(
        terminals.map(terminal =>
          prisma.syncLog.create({
            data: {
              terminalId: terminal.id,
              direction: 'CSU_TO_TERMINAL',
              entityType,
              entityId,
              operation,
              data: JSON.stringify(data),
              status: 'PENDING',
              priority: 8, // High priority for cloud updates
            },
          })
        )
      );
    } catch (error: any) {
      await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'FAILED',
          errorMessage: error.message,
        },
      });

      throw error;
    }
  }

  /**
   * Apply entity operation to database
   */
  private async applyEntityOperation(
    entityType: string,
    entityId: string,
    operation: string,
    data: any
  ) {
    const modelMap: any = {
      CUSTOMER: 'customer',
      PRODUCT: 'product',
      PRODUCT_VARIANT: 'productVariant',
      CATEGORY: 'category',
      BRAND: 'brand',
    };

    const model = modelMap[entityType];
    if (!model) {
      throw new Error(`Unknown entity type: ${entityType}`);
    }

    switch (operation) {
      case 'CREATE':
        await (prisma as any)[model].create({ data });
        break;

      case 'UPDATE':
        await (prisma as any)[model].update({
          where: { id: entityId },
          data,
        });
        break;

      case 'DELETE':
        await (prisma as any)[model].delete({
          where: { id: entityId },
        });
        break;

      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  /**
   * Get cloud endpoint for entity type
   */
  private getCloudEndpoint(entityType: string): string {
    const endpoints: Record<string, string> = {
      CUSTOMER: '/customers',
      PRODUCT: '/products',
      PRODUCT_VARIANT: '/products/variants',
      SALE_ORDER: '/orders',
      INVENTORY_ITEM: '/inventory',
      CATEGORY: '/categories',
      BRAND: '/brands',
    };

    return endpoints[entityType] || `/${entityType.toLowerCase()}`;
  }

  /**
   * Queue data for cloud sync
   */
  async queueForCloudSync(
    entityType: string,
    entityId: string,
    operation: string,
    data: any
  ) {
    if (!this.isEnabled) {
      return;
    }

    await prisma.syncLog.create({
      data: {
        terminalId: '', // CSU-initiated sync
        direction: 'CSU_TO_CLOUD',
        entityType,
        entityId,
        operation,
        data: JSON.stringify(data),
        status: 'PENDING',
        priority: 5,
      },
    });

    console.log(`[Cloud Sync] Queued ${entityType} ${entityId} for cloud sync`);
  }

  /**
   * Manual trigger for cloud sync
   */
  async triggerManualSync() {
    console.log('[Cloud Sync] Manual sync triggered');
    await this.syncToCloud();
    await this.pullFromCloud();
  }
}

// Export singleton instance
export const cloudSync = new CloudSyncService();
