import { z } from 'zod';

// ============================================
// TERMINAL SCHEMAS
// ============================================

export const registerTerminalSchema = z.object({
  terminalCode: z.string().min(1, 'Terminal code is required'),
  terminalName: z.string().min(1, 'Terminal name is required'),
  locationId: z.string().uuid().optional(),
  macAddress: z.string().optional(),
  registeredBy: z.string().optional(),
});

export const updateTerminalSchema = z.object({
  terminalName: z.string().min(1).optional(),
  locationId: z.string().uuid().optional(),
  isActive: z.boolean().optional(),
});

export const heartbeatSchema = z.object({
  version: z.string().optional(),
});

// ============================================
// SYNC SCHEMAS
// ============================================

export const syncItemSchema = z.object({
  entityType: z.string().min(1),
  entityId: z.string().uuid().optional(),
  operation: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  data: z.any(),
  sourceTimestamp: z.string().datetime().optional(),
});

export const pushSyncSchema = z.object({
  terminalId: z.string().uuid('Invalid terminal ID'),
  data: z.array(syncItemSchema).min(1, 'At least one sync item required'),
});

export const acknowledgeSyncSchema = z.object({
  terminalId: z.string().uuid('Invalid terminal ID'),
  syncLogIds: z.array(z.string().uuid()).min(1, 'At least one sync log ID required'),
});

export const reportFailureSchema = z.object({
  syncLogId: z.string().uuid('Invalid sync log ID'),
  terminalId: z.string().uuid('Invalid terminal ID'),
  error: z.string().min(1, 'Error message is required'),
});

export const resolveConflictSchema = z.object({
  resolution: z.enum(['TERMINAL_WINS', 'CSU_WINS', 'MERGE', 'MANUAL']),
  resolvedBy: z.string().optional(),
});

export const broadcastSchema = z.object({
  entityType: z.string().min(1, 'Entity type is required'),
  entityId: z.string().uuid('Invalid entity ID').optional(),
  operation: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  data: z.any(),
  priority: z.number().min(1).max(10).optional(),
});

// ============================================
// QUERY SCHEMAS
// ============================================

export const paginationSchema = z.object({
  take: z.string().regex(/^\d+$/).transform(Number).optional(),
  skip: z.string().regex(/^\d+$/).transform(Number).optional(),
  search: z.string().optional(),
});

export const syncStatsQuerySchema = z.object({
  terminalId: z.string().uuid().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export const salesSummaryQuerySchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  locationId: z.string().uuid().optional(),
});

export const lowStockQuerySchema = z.object({
  threshold: z.string().regex(/^\d+$/).transform(Number).optional(),
  locationId: z.string().uuid().optional(),
});

// ============================================
// PRODUCT SCHEMAS
// ============================================

export const createProductSchema = z.object({
  code: z.string().min(1, 'Product code is required'),
  name: z.string().min(1, 'Product name is required'),
  description: z.string().optional(),
  type: z.string().optional().default('SIMPLE'),
  isActive: z.boolean().optional().default(true),
  imageUrl: z.string().optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  taxCategoryId: z.string().optional(),
  variants: z.array(z.object({
    sku: z.string(),
    name: z.string().optional(),
    price: z.number(),
    cost: z.number().optional().default(0),
    compareAtPrice: z.number().optional(),
    color: z.string().optional(),
    size: z.string().optional(),
    material: z.string().optional(),
    barcode: z.string().optional(),
    upc: z.string().optional(),
    ean: z.string().optional(),
    weight: z.number().optional(),
    weightUnit: z.string().optional(),
    isActive: z.boolean().optional().default(true),
  })).optional(),
});

export const updateProductSchema = z.object({
  code: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  type: z.string().optional(),
  isActive: z.boolean().optional(),
  imageUrl: z.string().optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  taxCategoryId: z.string().optional(),
});

// ============================================
// PARAM SCHEMAS
// ============================================

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid UUID'),
});

export const terminalIdParamSchema = z.object({
  terminalId: z.string().uuid('Invalid terminal ID'),
});
