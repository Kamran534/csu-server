import { Router } from 'express';
import * as orderController from '../controllers/order.controller';
import { validateParams } from '../middleware/validation.middleware';
import { uuidParamSchema } from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/orders:
 *   get:
 *     tags:
 *       - Orders
 *     summary: List all orders (aggregated from all terminals)
 *     description: Returns paginated list of orders with optional filters
 *     parameters:
 *       - in: query
 *         name: take
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Number of orders to return
 *       - in: query
 *         name: skip
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Number of orders to skip
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [OPEN, COMPLETED, VOIDED, PARKED, ON_HOLD]
 *         description: Filter by order status
 *       - in: query
 *         name: locationId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by location
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date filter
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: End date filter
 *     responses:
 *       200:
 *         description: List of orders
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 value:
 *                   type: array
 *                   items:
 *                     type: object
 *                 count:
 *                   type: integer
 *                 total:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/', orderController.listOrders);

/**
 * @swagger
 * /api/orders/{id}:
 *   get:
 *     tags:
 *       - Orders
 *     summary: Get order details
 *     description: Returns detailed order information including line items, payments, and discounts
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Order ID
 *     responses:
 *       200:
 *         description: Order details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/:id', validateParams(uuidParamSchema), orderController.getOrder);

/**
 * @swagger
 * /api/orders/number/{orderNumber}:
 *   get:
 *     tags:
 *       - Orders
 *     summary: Find order by order number
 *     description: Search for order by its order number (e.g., SO25102700001)
 *     parameters:
 *       - in: path
 *         name: orderNumber
 *         required: true
 *         schema:
 *           type: string
 *         description: Order number to search for
 *         example: SO25102700001
 *     responses:
 *       200:
 *         description: Order found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/number/:orderNumber', orderController.getOrderByNumber);

/**
 * @swagger
 * /api/orders/{id}/serials:
 *   get:
 *     tags:
 *       - Orders
 *     summary: List serial numbers linked to an order
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Serial numbers
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/:id/serials', orderController.getOrderSerials);

export default router;
