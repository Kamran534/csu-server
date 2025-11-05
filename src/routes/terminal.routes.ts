import { Router } from 'express';
import * as terminalController from '../controllers/terminal.controller';
import { validate, validateParams } from '../middleware/validation.middleware';
import {
  registerTerminalSchema,
  updateTerminalSchema,
  heartbeatSchema,
  uuidParamSchema,
} from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/terminals:
 *   get:
 *     tags:
 *       - Terminals
 *     summary: List all registered terminals
 *     description: Returns a list of all terminals with their current status and location
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ONLINE, OFFLINE, SYNCING, ERROR]
 *         description: Filter by terminal status
 *       - in: query
 *         name: locationId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by location ID
 *     responses:
 *       200:
 *         description: List of terminals
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 value:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Terminal'
 *                 count:
 *                   type: integer
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/', terminalController.listTerminals);

/**
 * @swagger
 * /api/terminals/{id}:
 *   get:
 *     tags:
 *       - Terminals
 *     summary: Get terminal details
 *     description: Returns detailed information about a specific terminal including recent sync logs and conflicts
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Terminal ID
 *     responses:
 *       200:
 *         description: Terminal details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Terminal'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/:id', validateParams(uuidParamSchema), terminalController.getTerminal);

/**
 * @swagger
 * /api/terminals:
 *   post:
 *     tags:
 *       - Terminals
 *     summary: Register a new terminal
 *     description: Register a new POS terminal with the CSU server. Returns an API key for authentication.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - terminalCode
 *               - terminalName
 *             properties:
 *               terminalCode:
 *                 type: string
 *                 example: "TERM001"
 *                 description: Unique terminal code
 *               terminalName:
 *                 type: string
 *                 example: "Checkout Counter 1"
 *                 description: Friendly name for the terminal
 *               locationId:
 *                 type: string
 *                 format: uuid
 *                 description: Store location ID
 *               macAddress:
 *                 type: string
 *                 example: "00:1B:44:11:3A:B7"
 *                 description: Terminal MAC address
 *               registeredBy:
 *                 type: string
 *                 description: User who registered this terminal
 *     responses:
 *       201:
 *         description: Terminal registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Terminal'
 *                 - type: object
 *                   properties:
 *                     apiKey:
 *                       type: string
 *                       description: API key for authentication (save this securely!)
 *                     message:
 *                       type: string
 *       409:
 *         description: Terminal code already exists
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/', validate(registerTerminalSchema), terminalController.registerTerminal);

/**
 * @swagger
 * /api/terminals/{id}:
 *   patch:
 *     tags:
 *       - Terminals
 *     summary: Update terminal information
 *     description: Update terminal name, location, or active status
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
 *             properties:
 *               terminalName:
 *                 type: string
 *               locationId:
 *                 type: string
 *                 format: uuid
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Terminal updated
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.patch(
  '/:id',
  validateParams(uuidParamSchema),
  validate(updateTerminalSchema),
  terminalController.updateTerminal
);

/**
 * @swagger
 * /api/terminals/{id}/regenerate-key:
 *   post:
 *     tags:
 *       - Terminals
 *     summary: Regenerate terminal API key
 *     description: Generate a new API key for the terminal. Old key will be invalidated.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: API key regenerated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 terminalId:
 *                   type: string
 *                 apiKey:
 *                   type: string
 *                 message:
 *                   type: string
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/:id/regenerate-key', validateParams(uuidParamSchema), terminalController.regenerateApiKey);

/**
 * @swagger
 * /api/terminals/{id}/heartbeat:
 *   post:
 *     tags:
 *       - Terminals
 *     summary: Send terminal heartbeat
 *     description: Update terminal status and last heartbeat timestamp
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               version:
 *                 type: string
 *                 description: Software version
 *     responses:
 *       200:
 *         description: Heartbeat received
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post(
  '/:id/heartbeat',
  validateParams(uuidParamSchema),
  validate(heartbeatSchema),
  terminalController.heartbeat
);

/**
 * @swagger
 * /api/terminals/{id}:
 *   delete:
 *     tags:
 *       - Terminals
 *     summary: Delete (deregister) terminal
 *     description: Remove a terminal from the CSU system
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Terminal deleted
 *       404:
 *         description: Terminal not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', validateParams(uuidParamSchema), terminalController.deleteTerminal);

export default router;
