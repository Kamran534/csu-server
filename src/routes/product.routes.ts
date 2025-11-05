import { Router } from 'express';
import * as productController from '../controllers/product.controller';
import { validateParams, validateQuery, validate } from '../middleware/validation.middleware';
import { uuidParamSchema, paginationSchema, createProductSchema, updateProductSchema } from '../types/validation.schemas';

const router = Router();

/**
 * @swagger
 * /api/products:
 *   get:
 *     tags:
 *       - Products
 *     summary: List all products (aggregated from all terminals)
 *     description: Returns paginated list of products with optional search
 *     parameters:
 *       - in: query
 *         name: take
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Number of products to return
 *       - in: query
 *         name: skip
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Number of products to skip
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name, code, or description
 *     responses:
 *       200:
 *         description: List of products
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
router.get('/', validateQuery(paginationSchema), productController.listProducts);

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     tags:
 *       - Products
 *     summary: Get product details with inventory
 *     description: Returns detailed product information including variants and inventory levels
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Product ID
 *     responses:
 *       200:
 *         description: Product details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/:id', validateParams(uuidParamSchema), productController.getProduct);

/**
 * @swagger
 * /api/products/barcode/{barcode}:
 *   get:
 *     tags:
 *       - Products
 *     summary: Find product by barcode
 *     description: Search for product variant by barcode, UPC, or EAN
 *     parameters:
 *       - in: path
 *         name: barcode
 *         required: true
 *         schema:
 *           type: string
 *         description: Barcode, UPC, or EAN to search for
 *     responses:
 *       200:
 *         description: Product variant found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/barcode/:barcode', productController.getProductByBarcode);

/**
 * @swagger
 * /api/products:
 *   post:
 *     tags:
 *       - Products
 *     summary: Create a new product
 *     description: Creates a new product in the central database and broadcasts to all connected terminals
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *               - name
 *             properties:
 *               code:
 *                 type: string
 *                 example: "PROD001"
 *               name:
 *                 type: string
 *                 example: "Samsung Galaxy A55 8GB/128GB"
 *               description:
 *                 type: string
 *                 example: "Latest Samsung Galaxy A55 smartphone"
 *               type:
 *                 type: string
 *                 enum: [SIMPLE, VARIABLE, COMBO]
 *                 default: SIMPLE
 *               isActive:
 *                 type: boolean
 *                 default: true
 *               imageUrl:
 *                 type: string
 *                 example: "https://example.com/images/galaxy-a55.jpg"
 *               categoryId:
 *                 type: string
 *                 format: uuid
 *               brandId:
 *                 type: string
 *                 format: uuid
 *               taxCategoryId:
 *                 type: string
 *                 format: uuid
 *               variants:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - sku
 *                     - price
 *                   properties:
 *                     sku:
 *                       type: string
 *                       example: "SGA55-BLUE"
 *                     name:
 *                       type: string
 *                       example: "Samsung Galaxy A55 - Blue"
 *                     barcode:
 *                       type: string
 *                       example: "8806095512345"
 *                     upc:
 *                       type: string
 *                       example: "123456789012"
 *                     ean:
 *                       type: string
 *                     price:
 *                       type: number
 *                       example: 699.99
 *                     cost:
 *                       type: number
 *                       example: 580.00
 *                     compareAtPrice:
 *                       type: number
 *                     color:
 *                       type: string
 *                     size:
 *                       type: string
 *                     material:
 *                       type: string
 *                     weight:
 *                       type: number
 *                     weightUnit:
 *                       type: string
 *                     isActive:
 *                       type: boolean
 *                       default: true
 *     responses:
 *       201:
 *         description: Product created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post('/', validate(createProductSchema), productController.createProduct);

/**
 * @swagger
 * /api/products/{id}:
 *   patch:
 *     tags:
 *       - Products
 *     summary: Update product
 *     description: Updates product in the central database and broadcasts to all connected terminals
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Product ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [SIMPLE, VARIABLE, COMBO]
 *               isActive:
 *                 type: boolean
 *               imageUrl:
 *                 type: string
 *               categoryId:
 *                 type: string
 *                 format: uuid
 *               brandId:
 *                 type: string
 *                 format: uuid
 *               taxCategoryId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       200:
 *         description: Product updated successfully
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.patch('/:id', validateParams(uuidParamSchema), validate(updateProductSchema), productController.updateProduct);

export default router;
