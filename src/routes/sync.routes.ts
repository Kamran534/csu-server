import { Router } from 'express';
import * as syncController from '../controllers/sync.controller';
import { validate, validateParams } from '../middleware/validation.middleware';
import {
  pushSyncSchema,
  acknowledgeSyncSchema,
  reportFailureSchema,
  resolveConflictSchema,
  broadcastSchema,
  terminalIdParamSchema,
  uuidParamSchema,
} from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/sync/push:
 *   post:
 *     tags:
 *       - Synchronization
 *     summary: Terminal pushes data to CSU
 *     description: Terminal sends batch of sync items to CSU for processing. CSU will update central database and broadcast to other terminals if needed.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - terminalId
 *               - data
 *             properties:
 *               terminalId:
 *                 type: string
 *                 format: uuid
 *                 description: ID of the terminal pushing data
 *               data:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - entityType
 *                     - operation
 *                     - data
 *                   properties:
 *                     entityType:
 *                       type: string
 *                       enum: [CUSTOMER, CUSTOMER_ADDRESS, CUSTOMER_GROUP, PRODUCT, PRODUCT_VARIANT, SALE_ORDER, PAYMENT, DISCOUNT, INVENTORY_ITEM, STOCK_ADJUSTMENT, STOCK_TRANSFER, SERIAL_NUMBER, RETURN_ORDER, PARKED_ORDER, EXCHANGE_ORDER, SHIFT, LOCATION, CATEGORY, BRAND, TAX_CATEGORY, TAX_RATE]
 *                       description: Type of entity being synced
 *                     entityId:
 *                       type: string
 *                       format: uuid
 *                       description: ID of the entity (for UPDATE/DELETE)
 *                     operation:
 *                       type: string
 *                       enum: [CREATE, UPDATE, DELETE]
 *                       description: Operation to perform
 *                     data:
 *                       type: object
 *                       description: Entity data
 *                     sourceTimestamp:
 *                       type: string
 *                       format: date-time
 *                       description: When the change occurred on the terminal
 *           example:
 *             terminalId: "123e4567-e89b-12d3-a456-426614174000"
 *             data:
 *               - entityType: "SALE_ORDER"
 *                 operation: "CREATE"
 *                 data:
 *                   orderNumber: "SO25102700001"
 *                   total: 150.00
 *                   customerId: "cust-uuid"
 *               - entityType: "INVENTORY_ITEM"
 *                 entityId: "inv-uuid"
 *                 operation: "UPDATE"
 *                 data:
 *                   quantityDelta: -5
 *     responses:
 *       200:
 *         description: Sync data processed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 results:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       syncLogId:
 *                         type: string
 *                       entityType:
 *                         type: string
 *                       status:
 *                         type: string
 *                         enum: [success, failed, conflict]
 *                 processed:
 *                   type: integer
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/push', validate(pushSyncSchema), syncController.pushSync);

/**
 * @swagger
 * /api/sync/pull/{terminalId}:
 *   get:
 *     tags:
 *       - Synchronization
 *     summary: Terminal pulls pending updates from CSU
 *     description: Terminal fetches pending sync items that need to be applied locally
 *     parameters:
 *       - in: path
 *         name: terminalId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Terminal ID
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 50
 *         description: Maximum number of items to fetch
 *     responses:
 *       200:
 *         description: Pending sync items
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
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/pull/:terminalId', validateParams(terminalIdParamSchema), syncController.pullSync);

/**
 * @swagger
 * /api/sync/acknowledge:
 *   post:
 *     tags:
 *       - Synchronization
 *     summary: Terminal acknowledges successful sync
 *     description: Terminal confirms that sync items were applied successfully
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - terminalId
 *               - syncLogIds
 *             properties:
 *               terminalId:
 *                 type: string
 *                 format: uuid
 *               syncLogIds:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: uuid
 *           example:
 *             terminalId: "123e4567-e89b-12d3-a456-426614174000"
 *             syncLogIds: ["sync-1-uuid", "sync-2-uuid"]
 *     responses:
 *       200:
 *         description: Sync acknowledged
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/acknowledge', validate(acknowledgeSyncSchema), syncController.acknowledgeSync);

/**
 * @swagger
 * /api/sync/failed:
 *   post:
 *     tags:
 *       - Synchronization
 *     summary: Terminal reports sync failure
 *     description: Terminal reports that a sync item failed to apply
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - syncLogId
 *               - terminalId
 *               - error
 *             properties:
 *               syncLogId:
 *                 type: string
 *                 format: uuid
 *               terminalId:
 *                 type: string
 *                 format: uuid
 *               error:
 *                 type: string
 *     responses:
 *       200:
 *         description: Failure recorded
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/failed', validate(reportFailureSchema), syncController.reportFailure);

/**
 * @swagger
 * /api/sync/conflicts:
 *   get:
 *     tags:
 *       - Synchronization
 *     summary: Get sync conflicts
 *     description: List conflicts that occurred during synchronization
 *     parameters:
 *       - in: query
 *         name: terminalId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: resolution
 *         schema:
 *           type: string
 *           enum: [PENDING, TERMINAL_WINS, CSU_WINS, MERGE, MANUAL]
 *     responses:
 *       200:
 *         description: List of conflicts
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/conflicts', syncController.getConflicts);

/**
 * @swagger
 * /api/sync/conflicts/{id}/resolve:
 *   post:
 *     tags:
 *       - Synchronization
 *     summary: Resolve a sync conflict
 *     description: Apply a resolution strategy to a pending conflict
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - resolution
 *             properties:
 *               resolution:
 *                 type: string
 *                 enum: [TERMINAL_WINS, CSU_WINS, MERGE, MANUAL]
 *               resolvedBy:
 *                 type: string
 *     responses:
 *       200:
 *         description: Conflict resolved
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post(
  '/conflicts/:id/resolve',
  validateParams(uuidParamSchema),
  validate(resolveConflictSchema),
  syncController.resolveConflict
);

/**
 * @swagger
 * /api/sync/broadcast:
 *   post:
 *     tags:
 *       - Synchronization
 *     summary: Broadcast update to all terminals
 *     description: CSU broadcasts an update to all active terminals (e.g., price change, product update)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - entityType
 *               - operation
 *               - data
 *             properties:
 *               entityType:
 *                 type: string
 *               entityId:
 *                 type: string
 *                 format: uuid
 *               operation:
 *                 type: string
 *                 enum: [CREATE, UPDATE, DELETE]
 *               data:
 *                 type: object
 *               priority:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 10
 *                 default: 5
 *           example:
 *             entityType: "PRODUCT_VARIANT"
 *             entityId: "variant-uuid"
 *             operation: "UPDATE"
 *             data:
 *               price: 29.99
 *             priority: 8
 *     responses:
 *       200:
 *         description: Broadcast created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 terminals:
 *                   type: integer
 *                 onlineTerminals:
 *                   type: integer
 *                 syncLogs:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/broadcast', validate(broadcastSchema), syncController.broadcast);

/**
 * @swagger
 * /api/sync/stats:
 *   get:
 *     tags:
 *       - Synchronization
 *     summary: Get sync statistics
 *     description: Get statistics about sync operations
 *     parameters:
 *       - in: query
 *         name: terminalId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: Sync statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: integer
 *                 pending:
 *                   type: integer
 *                 processing:
 *                   type: integer
 *                 completed:
 *                   type: integer
 *                 failed:
 *                   type: integer
 *                 conflicts:
 *                   type: integer
 *                 successRate:
 *                   type: string
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/stats', syncController.getSyncStats);

export default router;
