import { Request, Response } from 'express';
import { prisma } from '../server';

/**
 * Health check endpoint
 */
export async function checkHealth(req: Request, res: Response) {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;

    // Get terminal statistics
    const [onlineCount, totalCount] = await Promise.all([
      prisma.terminal.count({ where: { status: 'ONLINE' } }),
      prisma.terminal.count(),
    ]);

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      terminals: {
        online: onlineCount,
        total: totalCount,
      },
    });
  } catch (error) {
    console.error('[Health] Check failed:', error);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Database connection failed',
    });
  }
}
