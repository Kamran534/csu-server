import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller';
import { validateQuery } from '../middleware/validation.middleware';
import { salesSummaryQuerySchema, lowStockQuerySchema } from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/dashboard/overview:
 *   get:
 *     tags:
 *       - Dashboard
 *     summary: Get dashboard overview statistics
 *     description: Returns aggregated statistics including terminals, data counts, and sync status
 *     responses:
 *       200:
 *         description: Dashboard overview
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 terminals:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                     online:
 *                       type: integer
 *                     offline:
 *                       type: integer
 *                 data:
 *                   type: object
 *                   properties:
 *                     customers:
 *                       type: integer
 *                     products:
 *                       type: integer
 *                     orders:
 *                       type: integer
 *                     todayOrders:
 *                       type: integer
 *                 sync:
 *                   type: object
 *                   properties:
 *                     pending:
 *                       type: integer
 *                     failed:
 *                       type: integer
 *                     conflicts:
 *                       type: integer
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       500:
 *         description: Server error
 */
router.get('/overview', dashboardController.getOverview);

/**
 * @swagger
 * /api/dashboard/sales-summary:
 *   get:
 *     tags:
 *       - Dashboard
 *     summary: Get sales summary
 *     description: Returns sales statistics for a given date range and location
 *     parameters:
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for sales summary
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: End date for sales summary
 *       - in: query
 *         name: locationId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by location
 *     responses:
 *       200:
 *         description: Sales summary
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalOrders:
 *                   type: integer
 *                 totalRevenue:
 *                   type: number
 *                 totalSubtotal:
 *                   type: number
 *                 totalTax:
 *                   type: number
 *                 totalDiscount:
 *                   type: number
 *                 averageOrderValue:
 *                   type: number
 *       500:
 *         description: Server error
 */
router.get('/sales-summary', validateQuery(salesSummaryQuerySchema), dashboardController.getSalesSummary);

/**
 * @swagger
 * /api/dashboard/terminal-activity:
 *   get:
 *     tags:
 *       - Dashboard
 *     summary: Get terminal activity
 *     description: Returns activity information for all terminals
 *     responses:
 *       200:
 *         description: Terminal activity
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 value:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       code:
 *                         type: string
 *                       name:
 *                         type: string
 *                       status:
 *                         type: string
 *                       location:
 *                         type: string
 *                       lastHeartbeat:
 *                         type: string
 *                         format: date-time
 *                       lastSync:
 *                         type: string
 *                         format: date-time
 *                       syncCount:
 *                         type: integer
 *                       conflictCount:
 *                         type: integer
 *                 count:
 *                   type: integer
 *       500:
 *         description: Server error
 */
router.get('/terminal-activity', dashboardController.getTerminalActivity);

/**
 * @swagger
 * /api/dashboard/recent-syncs:
 *   get:
 *     tags:
 *       - Dashboard
 *     summary: Get recent sync activity
 *     description: Returns recent sync operations across all terminals
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Number of recent syncs to return
 *     responses:
 *       200:
 *         description: Recent syncs
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 value:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/SyncLog'
 *                 count:
 *                   type: integer
 *       500:
 *         description: Server error
 */
router.get('/recent-syncs', dashboardController.getRecentSyncs);

/**
 * @swagger
 * /api/dashboard/low-stock:
 *   get:
 *     tags:
 *       - Dashboard
 *     summary: Get low stock items across all locations
 *     description: Returns products with inventory below threshold
 *     parameters:
 *       - in: query
 *         name: threshold
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Stock threshold
 *       - in: query
 *         name: locationId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by location
 *     responses:
 *       200:
 *         description: Low stock items
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 value:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       variantId:
 *                         type: string
 *                       sku:
 *                         type: string
 *                       productName:
 *                         type: string
 *                       variantName:
 *                         type: string
 *                       location:
 *                         type: string
 *                       quantityOnHand:
 *                         type: integer
 *                       quantityAvailable:
 *                         type: integer
 *                       quantityReserved:
 *                         type: integer
 *                       reorderPoint:
 *                         type: integer
 *                 count:
 *                   type: integer
 *       500:
 *         description: Server error
 */
router.get('/low-stock', validateQuery(lowStockQuerySchema), dashboardController.getLowStock);

export default router;
