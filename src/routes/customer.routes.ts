import { Router } from 'express';
import * as customerController from '../controllers/customer.controller';
import { validateParams, validateQuery } from '../middleware/validation.middleware';
import { uuidParamSchema, paginationSchema } from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/customers:
 *   get:
 *     tags:
 *       - Customers
 *     summary: List all customers (aggregated from all terminals)
 *     description: Returns paginated list of customers with optional search
 *     parameters:
 *       - in: query
 *         name: take
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Number of customers to return
 *       - in: query
 *         name: skip
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Number of customers to skip
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name, email, phone, or code
 *     responses:
 *       200:
 *         description: List of customers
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
 *       500:
 *         description: Server error
 */
router.get('/', validateQuery(paginationSchema), customerController.listCustomers);

/**
 * @swagger
 * /api/customers/{id}:
 *   get:
 *     tags:
 *       - Customers
 *     summary: Get customer details
 *     description: Returns detailed customer information including addresses and recent orders
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Customer ID
 *     responses:
 *       200:
 *         description: Customer details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: Customer not found
 *       500:
 *         description: Server error
 */
router.get('/:id', validateParams(uuidParamSchema), customerController.getCustomer);

export default router;
