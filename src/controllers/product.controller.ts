import { Request, Response } from 'express';
import { prisma, broadcastToAllTerminals } from '../server';
import { broadcastUpdateToTerminals } from '../services/sync.service';

/**
 * List all products (aggregated from all terminals)
 */
export async function listProducts(req: Request, res: Response) {
  try {
    const { take = '20', skip = '0', search } = req.query;

    const where: any = { isActive: true };

    if (search) {
      where.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { code: { contains: search as string, mode: 'insensitive' } },
        { description: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        take: parseInt(take as string),
        skip: parseInt(skip as string),
        include: {
          category: true,
          brand: true,
          variants: {
            take: 5,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      value: products,
      count: products.length,
      total,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get product details with inventory
 */
export async function getProduct(req: Request, res: Response) {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        category: true,
        brand: true,
        variants: {
          include: {
            inventoryItems: {
              include: {
                location: true,
              },
            },
          },
        },
      },
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(product);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Find product by barcode
 */
export async function getProductByBarcode(req: Request, res: Response) {
  try {
    const variant = await prisma.productVariant.findFirst({
      where: {
        OR: [
          { barcode: req.params.barcode },
          { upc: req.params.barcode },
        ],
      },
      include: {
        product: {
          include: {
            category: true,
            brand: true,
          },
        },
        inventoryItems: {
          include: {
            location: true,
          },
        },
      },
    });

    if (!variant) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(variant);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Create a new product and broadcast to all terminals
 */
export async function createProduct(req: Request, res: Response) {
  try {
    const data = req.body;
    const { variants, ...productData } = data;

    // Prepare product data with null foreign keys if references don't exist
    const createData: any = {
      code: productData.code,
      name: productData.name,
      description: productData.description || null,
      type: productData.type || 'SIMPLE',
      imageUrl: productData.imageUrl || null,
      isActive: productData.isActive !== undefined ? productData.isActive : true,
    };

    // Only set foreign keys if the referenced records exist
    // Try to find by code first, then by id
    if (productData.categoryId) {
      let categoryExists = await prisma.category.findUnique({
        where: { code: productData.categoryId },
      });
      if (!categoryExists) {
        categoryExists = await prisma.category.findUnique({
          where: { id: productData.categoryId },
        });
      }
      if (categoryExists) {
        createData.categoryId = categoryExists.id;
      }
    }

    if (productData.brandId) {
      let brandExists = await prisma.brand.findUnique({
        where: { code: productData.brandId },
      });
      if (!brandExists) {
        brandExists = await prisma.brand.findUnique({
          where: { id: productData.brandId },
        });
      }
      if (brandExists) {
        createData.brandId = brandExists.id;
      }
    }

    if (productData.taxCategoryId) {
      let taxCategoryExists = await prisma.taxCategory.findUnique({
        where: { code: productData.taxCategoryId },
      });
      if (!taxCategoryExists) {
        taxCategoryExists = await prisma.taxCategory.findUnique({
          where: { id: productData.taxCategoryId },
        });
      }
      if (taxCategoryExists) {
        createData.taxCategoryId = taxCategoryExists.id;
      }
    }

    // Create product with variants in a transaction
    const product = await prisma.$transaction(async (tx) => {
      // Create the product
      const newProduct = await tx.product.create({
        data: createData,
        include: {
          category: true,
          brand: true,
        },
      });

      // Create variants if provided
      if (variants && Array.isArray(variants)) {
        const variantsData = variants.map((variant: any) => ({
          ...variant,
          productId: newProduct.id,
        }));

        await tx.productVariant.createMany({
          data: variantsData,
        });
      }

      return newProduct;
    });

    // Get full product with variants for response
    const fullProduct = await prisma.product.findUnique({
      where: { id: product.id },
      include: {
        category: true,
        brand: true,
        variants: true,
      },
    });

    // Broadcast to all connected terminals via WebSocket
    console.log('[Product Controller] Broadcasting product creation to terminals...');
    const broadcastCount = broadcastToAllTerminals({
      type: 'PRODUCT_CREATED',
      entityType: 'PRODUCT',
      entityId: product.id,
      operation: 'CREATE',
      data: fullProduct,
      timestamp: new Date().toISOString(),
      priority: 7,
    });
    console.log(`[Product Controller] ✅ Product created and broadcasted to ${broadcastCount} terminal(s)`);

    // Create sync logs for all terminals (for offline catch-up)
    try {
      await broadcastUpdateToTerminals('PRODUCT', product.id, 'CREATE', fullProduct);
      console.log('[Product Controller] ✅ Sync logs created for offline terminals');
    } catch (e) {
      console.error('[Product Controller] Failed to create sync logs:', e);
    }

    res.status(201).json(fullProduct);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Update product and broadcast to all terminals
 */
export async function updateProduct(req: Request, res: Response) {
  try {
    const productId = req.params.id;
    const data = req.body;

    // Check if product exists
    const existingProduct = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existingProduct) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Update the product
    const product = await prisma.product.update({
      where: { id: productId },
      data,
      include: {
        category: true,
        brand: true,
        variants: true,
      },
    });

    // Broadcast to all connected terminals via WebSocket
    broadcastToAllTerminals({
      type: 'PRODUCT_UPDATED',
      entityType: 'PRODUCT',
      entityId: product.id,
      operation: 'UPDATE',
      data: product,
      timestamp: new Date().toISOString(),
      priority: 7,
    });

    // Create sync logs for all terminals (for offline catch-up)
    try {
      await broadcastUpdateToTerminals('PRODUCT', product.id, 'UPDATE', product);
      console.log('[Product Controller] ✅ Sync logs created for offline terminals (update)');
    } catch (e) {
      console.error('[Product Controller] Failed to create sync logs (update):', e);
    }

    res.json(product);
  } catch (error: any) {
    throw error;
  }
}
