import { Request, Response } from 'express';
import { prisma } from '../server';

/**
 * Get dashboard overview statistics
 */
export async function getOverview(req: Request, res: Response) {
  try {
    const [
      totalTerminals,
      onlineTerminals,
      totalCustomers,
      totalProducts,
      totalOrders,
      todayOrders,
      pendingSyncs,
      failedSyncs,
      activeConflicts,
    ] = await Promise.all([
      prisma.terminal.count(),
      prisma.terminal.count({ where: { status: 'ONLINE' } }),
      prisma.customer.count({ where: { isActive: true } }),
      prisma.product.count({ where: { isActive: true } }),
      prisma.saleOrder.count(),
      prisma.saleOrder.count({
        where: {
          createdAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
      prisma.syncLog.count({ where: { status: 'PENDING' } }),
      prisma.syncLog.count({ where: { status: 'FAILED' } }),
      prisma.syncConflict.count({ where: { resolution: 'PENDING' } }),
    ]);

    res.json({
      terminals: {
        total: totalTerminals,
        online: onlineTerminals,
        offline: totalTerminals - onlineTerminals,
      },
      data: {
        customers: totalCustomers,
        products: totalProducts,
        orders: totalOrders,
        todayOrders,
      },
      sync: {
        pending: pendingSyncs,
        failed: failedSyncs,
        conflicts: activeConflicts,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get sales summary
 */
export async function getSalesSummary(req: Request, res: Response) {
  try {
    const { startDate, endDate, locationId } = req.query;

    const where: any = {
      status: 'COMPLETED',
    };

    if (startDate || endDate) {
      where.completedAt = {};
      if (startDate) where.completedAt.gte = new Date(startDate as string);
      if (endDate) where.completedAt.lte = new Date(endDate as string);
    }

    if (locationId) {
      where.locationId = locationId;
    }

    const orders = await prisma.saleOrder.findMany({
      where,
      select: {
        total: true,
        subtotal: true,
        taxAmount: true,
        discountAmount: true,
        completedAt: true,
      },
    });

    const summary = {
      totalOrders: orders.length,
      totalRevenue: orders.reduce((sum, o) => sum + o.total, 0),
      totalSubtotal: orders.reduce((sum, o) => sum + o.subtotal, 0),
      totalTax: orders.reduce((sum, o) => sum + o.taxAmount, 0),
      totalDiscount: orders.reduce((sum, o) => sum + o.discountAmount, 0),
      averageOrderValue: orders.length > 0 ? orders.reduce((sum, o) => sum + o.total, 0) / orders.length : 0,
    };

    res.json(summary);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get terminal activity
 */
export async function getTerminalActivity(req: Request, res: Response) {
  try {
    const terminals = await prisma.terminal.findMany({
      include: {
        location: true,
        _count: {
          select: {
            syncLogs: true,
            conflicts: true,
          },
        },
      },
      orderBy: { lastHeartbeat: 'desc' },
    });

    const activity = terminals.map(terminal => ({
      id: terminal.id,
      code: terminal.terminalCode,
      name: terminal.terminalName,
      status: terminal.status,
      location: terminal.location?.name,
      lastHeartbeat: terminal.lastHeartbeat,
      lastSync: terminal.lastSyncAt,
      syncCount: terminal._count.syncLogs,
      conflictCount: terminal._count.conflicts,
    }));

    res.json({
      value: activity,
      count: activity.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get recent sync activity
 */
export async function getRecentSyncs(req: Request, res: Response) {
  try {
    const limit = parseInt(req.query.limit as string) || 20;

    const syncs = await prisma.syncLog.findMany({
      take: limit,
      orderBy: { startedAt: 'desc' },
      include: {
        terminal: {
          select: {
            terminalCode: true,
            terminalName: true,
          },
        },
      },
    });

    res.json({
      value: syncs,
      count: syncs.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get low stock items across all locations
 */
export async function getLowStock(req: Request, res: Response) {
  try {
    const threshold = parseInt(req.query.threshold as string) || 10;
    const locationId = req.query.locationId as string;

    const where: any = {
      quantityAvailable: {
        lte: threshold,
      },
    };

    if (locationId) {
      where.locationId = locationId;
    }

    const lowStock = await prisma.inventoryItem.findMany({
      where,
      include: {
        variant: {
          include: {
            product: true,
          },
        },
        location: true,
      },
      orderBy: { quantityAvailable: 'asc' },
    });

    const formatted = lowStock.map(item => ({
      variantId: item.variantId,
      sku: item.variant.sku,
      productName: item.variant.product.name,
      variantName: item.variant.name,
      location: item.location.name,
      quantityOnHand: item.quantityOnHand,
      quantityAvailable: item.quantityAvailable,
      quantityReserved: item.quantityReserved,
      reorderPoint: item.reorderPoint,
    }));

    res.json({
      value: formatted,
      count: formatted.length,
    });
  } catch (error: any) {
    throw error;
  }
}
