import { Request, Response } from 'express';
import { prisma } from '../server';
import { processSyncData, markSyncFailed } from '../services/sync.service';
import { broadcastToAllTerminals } from '../server';

/**
 * Terminal pushes sync data to CSU
 */
export async function pushSync(req: Request, res: Response) {
  try {
    const { terminalId, data } = req.body;

    // Verify terminal exists
    const terminal = await prisma.terminal.findUnique({
      where: { id: terminalId },
    });

    if (!terminal) {
      return res.status(404).json({ error: 'Terminal not found' });
    }

    // Process sync data (batch)
    const results = await processSyncData(terminalId, data);

    // Update terminal sync timestamp
    await prisma.terminal.update({
      where: { id: terminalId },
      data: { lastSyncAt: new Date() },
    });

    // Calculate sync statistics
    const syncedCount = results.filter(r => r.status === 'success').length;
    const failedCount = results.filter(r => r.status === 'failed').length;
    const conflicts = results.filter(r => r.status === 'conflict');
    const errors = results
      .filter(r => r.status === 'failed')
      .map(r => ({ entityId: r.entityId, entityType: r.entityType, message: r.error }));

    res.json({
      success: true,
      syncedCount,
      failedCount,
      conflicts: conflicts.length > 0 ? conflicts : undefined,
      errors: errors.length > 0 ? errors : undefined,
    });

    // If inventory changed, broadcast to other terminals
    const inventoryChanges = results.filter(r => r.entityType === 'INVENTORY_ITEM');
    if (inventoryChanges.length > 0) {
      broadcastToAllTerminals({
        type: 'INVENTORY_UPDATE',
        data: inventoryChanges,
        sourceTerminal: terminalId,
      });
    }
  } catch (error: any) {
    throw error;
  }
}

/**
 * Terminal pulls pending updates from CSU
 */
export async function pullSync(req: Request, res: Response) {
  try {
    const { terminalId } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;

    // Get pending sync items for this terminal
    const syncLogs = await prisma.syncLog.findMany({
      where: {
        terminalId,
        direction: 'CSU_TO_TERMINAL',
        status: 'PENDING',
      },
      orderBy: [
        { priority: 'desc' },
        { startedAt: 'asc' },
      ],
      take: limit,
    });

    // Mark as processing
    if (syncLogs.length > 0) {
      await prisma.syncLog.updateMany({
        where: {
          id: { in: syncLogs.map(l => l.id) },
        },
        data: {
          status: 'PROCESSING',
        },
      });
    }

    res.json({
      value: syncLogs,
      count: syncLogs.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Terminal acknowledges successful sync
 */
export async function acknowledgeSync(req: Request, res: Response) {
  try {
    const { syncLogIds, terminalId } = req.body;

    // Mark sync logs as completed
    await prisma.syncLog.updateMany({
      where: {
        id: { in: syncLogIds },
        terminalId,
      },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });

    res.json({
      message: 'Sync acknowledged',
      count: syncLogIds.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Terminal reports sync failure
 */
export async function reportFailure(req: Request, res: Response) {
  try {
    const { syncLogId, terminalId, error } = req.body;

    await markSyncFailed(syncLogId, terminalId, error);

    res.json({
      message: 'Sync failure recorded',
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get sync conflicts
 */
export async function getConflicts(req: Request, res: Response) {
  try {
    const { terminalId, resolution } = req.query;

    const conflicts = await prisma.syncConflict.findMany({
      where: {
        ...(terminalId && { terminalId: terminalId as string }),
        ...(resolution && { resolution: resolution as any }),
      },
      include: {
        terminal: true,
      },
      orderBy: { detectedAt: 'desc' },
    });

    res.json({
      value: conflicts,
      count: conflicts.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Resolve sync conflict
 */
export async function resolveConflict(req: Request, res: Response) {
  try {
    const { resolution, resolvedBy } = req.body;

    const conflict = await prisma.syncConflict.update({
      where: { id: req.params.id },
      data: {
        resolution,
        resolvedBy,
        resolvedAt: new Date(),
      },
    });

    res.json({
      message: 'Conflict resolved',
      conflict,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Broadcast update to all terminals
 */
export async function broadcast(req: Request, res: Response) {
  try {
    const { entityType, entityId, operation, data, priority = 5 } = req.body;

    // Get all active terminals
    const terminals = await prisma.terminal.findMany({
      where: { isActive: true },
    });

    // Create sync logs for each terminal
    const syncLogs = await Promise.all(
      terminals.map(terminal =>
        prisma.syncLog.create({
          data: {
            terminalId: terminal.id,
            direction: 'CSU_TO_TERMINAL',
            entityType,
            entityId,
            operation,
            data: JSON.stringify(data),
            priority,
            status: 'PENDING',
          },
        })
      )
    );

    // Broadcast via WebSocket to online terminals
    const broadcastData = {
      type: 'SYNC_UPDATE',
      entityType,
      entityId,
      operation,
      data,
    };

    const onlineCount = broadcastToAllTerminals(broadcastData);

    res.json({
      message: 'Broadcast created',
      terminals: terminals.length,
      onlineTerminals: onlineCount,
      syncLogs: syncLogs.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get sync statistics
 */
export async function getSyncStats(req: Request, res: Response) {
  try {
    const { terminalId, startDate, endDate } = req.query;

    const where: any = {
      ...(terminalId && { terminalId: terminalId as string }),
    };

    if (startDate || endDate) {
      where.startedAt = {};
      if (startDate) where.startedAt.gte = new Date(startDate as string);
      if (endDate) where.startedAt.lte = new Date(endDate as string);
    }

    const [
      total,
      pending,
      processing,
      completed,
      failed,
      conflicts,
    ] = await Promise.all([
      prisma.syncLog.count({ where }),
      prisma.syncLog.count({ where: { ...where, status: 'PENDING' } }),
      prisma.syncLog.count({ where: { ...where, status: 'PROCESSING' } }),
      prisma.syncLog.count({ where: { ...where, status: 'COMPLETED' } }),
      prisma.syncLog.count({ where: { ...where, status: 'FAILED' } }),
      prisma.syncLog.count({ where: { ...where, status: 'CONFLICT' } }),
    ]);

    res.json({
      total,
      pending,
      processing,
      completed,
      failed,
      conflicts,
      successRate: total > 0 ? ((completed / total) * 100).toFixed(2) + '%' : '0%',
    });
  } catch (error: any) {
    throw error;
  }
}
