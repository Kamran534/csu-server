import { Router } from 'express';
import * as inventoryController from '../controllers/inventory.controller';

const router = Router();

/**
 * @swagger
 * /api/inventory/adjustments:
 *   get:
 *     tags:
 *       - Inventory
 *     summary: List stock adjustments (aggregated)
 *     parameters:
 *       - in: query
 *         name: take
 *         schema: { type: integer, default: 20 }
 *       - in: query
 *         name: skip
 *         schema: { type: integer, default: 0 }
 *       - in: query
 *         name: locationId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: List of stock adjustments
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/adjustments', inventoryController.listAdjustments);

/**
 * @swagger
 * /api/inventory/transfers:
 *   get:
 *     tags:
 *       - Inventory
 *     summary: List stock transfers (aggregated)
 *     parameters:
 *       - in: query
 *         name: take
 *         schema: { type: integer, default: 20 }
 *       - in: query
 *         name: skip
 *         schema: { type: integer, default: 0 }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [DRAFT, IN_TRANSIT, RECEIVED, CANCELLED] }
 *     responses:
 *       200:
 *         description: List of stock transfers
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/transfers', inventoryController.listTransfers);

export default router;


