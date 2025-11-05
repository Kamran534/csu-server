import { prisma } from '../server';
import { PrismaClient } from '@prisma/client';

interface SyncDataItem {
  entityType: string;
  entityId?: string;
  operation: 'CREATE' | 'UPDATE' | 'DELETE';
  data: any;
  sourceTimestamp?: Date;
}

/**
 * Process sync data from terminal
 */
export async function processSyncData(terminalId: string, items: SyncDataItem[]) {
  const results = [];

  for (const item of items) {
    try {
      const syncLog = await createSyncLog(terminalId, 'TERMINAL_TO_CSU', item);

      const result = await applySyncOperation(item, terminalId);

      await markSyncComplete(syncLog.id);

      results.push({
        syncLogId: syncLog.id,
        entityType: item.entityType,
        entityId: item.entityId,
        status: 'success',
        result,
      });
    } catch (error: any) {
      console.error('[Sync Service] Error processing item:', error);

      // Check if it's a conflict
      if (error.code === 'CONFLICT') {
        await createSyncConflict(terminalId, item, error.conflictData);

        results.push({
          entityType: item.entityType,
          entityId: item.entityId,
          status: 'conflict',
          error: error.message,
        });
      } else {
        results.push({
          entityType: item.entityType,
          entityId: item.entityId,
          status: 'failed',
          error: error.message,
        });
      }
    }
  }

  return results;
}

/**
 * Create a sync log entry
 */
export async function createSyncLog(
  terminalId: string,
  direction: 'TERMINAL_TO_CSU' | 'CSU_TO_TERMINAL' | 'CSU_TO_CLOUD' | 'CLOUD_TO_CSU',
  item: SyncDataItem
) {
  return await prisma.syncLog.create({
    data: {
      terminalId,
      direction,
      entityType: item.entityType,
      entityId: item.entityId,
      operation: item.operation,
      data: JSON.stringify(item.data),
      sourceTimestamp: item.sourceTimestamp,
      status: 'PROCESSING',
      attemptCount: 1,
    },
  });
}

/**
 * Mark sync as complete
 */
export async function markSyncComplete(syncLogId: string) {
  return await prisma.syncLog.update({
    where: { id: syncLogId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
    },
  });
}

/**
 * Mark sync as failed
 */
export async function markSyncFailed(syncLogId: string, terminalId: string, error: string) {
  const syncLog = await prisma.syncLog.findUnique({
    where: { id: syncLogId },
  });

  if (!syncLog) {
    throw new Error('Sync log not found');
  }

  return await prisma.syncLog.update({
    where: { id: syncLogId },
    data: {
      status: 'FAILED',
      errorMessage: error,
      attemptCount: syncLog.attemptCount + 1,
    },
  });
}

/**
 * Create sync conflict record
 */
async function createSyncConflict(terminalId: string, item: SyncDataItem, conflictData: any) {
  return await prisma.syncConflict.create({
    data: {
      terminalId,
      entityType: item.entityType,
      entityId: item.entityId || '',
      conflictType: 'CONCURRENT_UPDATE',
      localData: JSON.stringify(conflictData.incoming),
      csuData: JSON.stringify(conflictData.existing || conflictData.current),
      resolution: 'PENDING',
    },
  });
}

/**
 * Apply sync operation to database
 */
async function applySyncOperation(item: SyncDataItem, terminalId: string): Promise<any> {
  const { entityType, entityId, operation, data } = item;

  // Add data lineage tracking
  const enrichedData = {
    ...data,
    sourceTerminalId: terminalId,
    lastSyncedAt: new Date(),
  };

  switch (entityType) {
    case 'CUSTOMER':
      return await syncCustomer(entityId, operation, enrichedData);

    case 'PRODUCT':
      return await syncProductWithTerminal(entityId, operation, enrichedData, terminalId);

    case 'PRODUCT_VARIANT':
      return await syncProductVariant(entityId, operation, enrichedData);

    case 'SALE_ORDER':
      return await syncSaleOrder(entityId, operation, enrichedData);

    case 'INVENTORY_ITEM':
      return await syncInventoryItem(entityId, operation, enrichedData);

    case 'SHIFT':
      return await syncShift(entityId, operation, enrichedData);

    case 'LOCATION':
      return await syncLocation(entityId, operation, enrichedData);

    case 'CATEGORY':
      return await syncCategory(entityId, operation, enrichedData);

    case 'BRAND':
      return await syncBrand(entityId, operation, enrichedData);

    case 'TAX_CATEGORY':
      return await syncTaxCategory(entityId, operation, enrichedData);

    case 'TAX_RATE':
      return await syncTaxRate(entityId, operation, enrichedData);

    case 'STOCK_ADJUSTMENT':
      return await syncStockAdjustment(entityId, operation, enrichedData);

    case 'STOCK_TRANSFER':
      return await syncStockTransfer(entityId, operation, enrichedData);

    case 'SERIAL_NUMBER':
      return await syncSerialNumber(entityId, operation, enrichedData);

    case 'RETURN_ORDER':
      return await syncReturnOrder(entityId, operation, enrichedData);

    case 'PARKED_ORDER':
      return await syncParkedOrder(entityId, operation, enrichedData);

    case 'EXCHANGE_ORDER':
      return await syncExchangeOrder(entityId, operation, enrichedData);

    case 'PAYMENT':
      return await syncPayment(entityId, operation, enrichedData);

    case 'DISCOUNT':
      return await syncDiscount(entityId, operation, enrichedData);

    case 'CUSTOMER_GROUP':
      return await syncCustomerGroup(entityId, operation, enrichedData);

    case 'CUSTOMER_ADDRESS':
      return await syncCustomerAddress(entityId, operation, enrichedData);

    default:
      throw new Error(`Unknown entity type: ${entityType}`);
  }
}

/**
 * Sync customer with conflict detection
 */
async function syncCustomer(entityId: string | undefined, operation: string, data: any) {
  // Clean data - remove backend-proxy specific fields, keep only CSU schema fields
  const cleanData: any = {
    code: data.code,
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email ?? null,
    phone: data.phone ?? null,
    dateOfBirth: data.dateOfBirth ?? null,
    gender: data.gender ?? null,
    type: data.type ?? 'REGULAR',
    groupId: data.groupId ?? null,
    loyaltyPoints: data.loyaltyPoints ?? 0,
    totalSpent: data.totalSpent ?? 0,
    totalOrders: data.totalOrders ?? 0,
    creditLimit: data.creditLimit ?? null,
    currentBalance: data.currentBalance ?? 0,
    allowMarketing: data.allowMarketing ?? false,
    notes: data.notes ?? null,
    isActive: data.isActive !== undefined ? data.isActive : true,
    sourceTerminalId: data.sourceTerminalId ?? null,
    lastSyncedAt: data.lastSyncedAt ?? new Date(),
    lastModifiedBy: data.lastModifiedBy ?? null,
    version: data.version ?? 1,
  };

  // Include id if provided (for CREATE operations with pre-generated IDs)
  if (entityId) {
    cleanData.id = entityId;
  }

  switch (operation) {
    case 'CREATE':
      // Check for duplicates by code
      const existing = await prisma.customer.findUnique({
        where: { code: cleanData.code },
      });

      if (existing) {
        throw {
          code: 'CONFLICT',
          message: 'Customer with this code already exists',
          conflictData: { existing, incoming: cleanData },
        };
      }

      return await prisma.customer.create({ data: cleanData });

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');

      // Check version for conflict detection
      const current = await prisma.customer.findUnique({
        where: { id: entityId },
      });

      if (!current) {
        throw new Error('Customer not found');
      }

      // If versions don't match, there's a conflict
      if (cleanData.version && current.version !== cleanData.version - 1) {
        throw {
          code: 'CONFLICT',
          message: 'Customer was modified by another source',
          conflictData: { current, incoming: cleanData },
        };
      }

      return await prisma.customer.update({
        where: { id: entityId },
        data: {
          ...cleanData,
          version: { increment: 1 },
        },
      });

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.customer.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync product with terminal context
 */
async function syncProductWithTerminal(entityId: string | undefined, operation: string, data: any, terminalId: string) {
  return await syncProduct(entityId, operation, data, terminalId);
}

/**
 * Sync product
 */
async function syncProduct(entityId: string | undefined, operation: string, data: any, terminalId?: string) {
  // Map backend-proxy Product schema to CSU Product schema
  const mappedData: any = {
    code: data.productCode || data.code || `PROD-${Date.now()}`, // Map productCode to code (required)
    name: data.name, // Required
    description: data.description || null,
    imageUrl: data.imageUrl || data.images || null,
    isActive: data.isActive !== undefined ? data.isActive : true,
    type: 'SIMPLE', // Default type for CSU schema
    version: 1,
  };
  
  // Optional fields from backend-proxy
  if (data.categoryId) mappedData.categoryId = data.categoryId;
  if (data.brandId) mappedData.brandId = data.brandId;
  if (terminalId) mappedData.sourceTerminalId = terminalId;
  
  console.log('[Sync] Mapping product:', { original: data, mapped: mappedData });
  
  switch (operation) {
    case 'CREATE':
      try {
        return await prisma.product.create({ data: mappedData });
      } catch (error: any) {
        console.error('[Sync] Product CREATE error:', error.message);
        // If duplicate, update instead
        if (error.code === 'P2002') {
          return await prisma.product.update({
            where: { code: mappedData.code },
            data: { ...mappedData, version: { increment: 1 } },
          });
        }
        throw error;
      }

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.product.update({
        where: { id: entityId },
        data: {
          ...mappedData,
          version: { increment: 1 },
        },
      });

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.product.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync product variant
 */
async function syncProductVariant(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.productVariant.create({ data });

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.productVariant.update({
        where: { id: entityId },
        data: {
          ...data,
          version: { increment: 1 },
        },
      });

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.productVariant.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync sale order
 */
async function syncSaleOrder(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      // Create order with line items and payments in a transaction
      return await prisma.$transaction(async (tx) => {
        const { lines, payments, discounts, ...orderData } = data;

        const order = await tx.saleOrder.create({
          data: orderData,
        });

        if (lines && lines.length > 0) {
          await tx.saleOrderLine.createMany({
            data: lines.map((line: any) => ({
              ...line,
              orderId: order.id,
            })),
          });
        }

        if (payments && payments.length > 0) {
          await tx.payment.createMany({
            data: payments.map((payment: any) => ({
              ...payment,
              orderId: order.id,
            })),
          });
        }

        if (discounts && discounts.length > 0) {
          await tx.discount.createMany({
            data: discounts.map((discount: any) => ({
              ...discount,
              orderId: order.id,
            })),
          });
        }

        return order;
      });

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.saleOrder.update({
        where: { id: entityId },
        data: {
          ...data,
          version: { increment: 1 },
        },
      });

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.saleOrder.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync inventory item with smart conflict resolution
 */
async function syncInventoryItem(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.inventoryItem.create({ data });

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');

      // For inventory, use additive updates if it's a quantity change
      if (data.quantityDelta !== undefined) {
        // Additive update - add/subtract from current quantity
        return await prisma.inventoryItem.update({
          where: { id: entityId },
          data: {
            quantityOnHand: {
              increment: data.quantityDelta,
            },
            quantityAvailable: {
              increment: data.quantityDelta,
            },
            lastSyncedAt: new Date(),
            version: { increment: 1 },
          },
        });
      } else {
        // Full update
        return await prisma.inventoryItem.update({
          where: { id: entityId },
          data: {
            ...data,
            version: { increment: 1 },
          },
        });
      }

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.inventoryItem.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync shift
 */
async function syncShift(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.shift.create({ data });

    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.shift.update({
        where: { id: entityId },
        data,
      });

    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.shift.delete({
        where: { id: entityId },
      });

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync location
 */
async function syncLocation(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.location.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.location.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.location.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync category
 */
async function syncCategory(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.category.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.category.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.category.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync brand
 */
async function syncBrand(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.brand.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.brand.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.brand.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync tax category
 */
async function syncTaxCategory(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.taxCategory.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.taxCategory.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.taxCategory.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync tax rate
 */
async function syncTaxRate(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.taxRate.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.taxRate.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.taxRate.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync stock adjustment (header + lines)
 */
async function syncStockAdjustment(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.$transaction(async (tx) => {
        const { lineItems, ...header } = data;
        const adj = await tx.stockAdjustment.create({ data: header });
        if (Array.isArray(lineItems) && lineItems.length) {
          await tx.stockAdjustmentLine.createMany({
            data: lineItems.map((l: any) => ({ ...l, adjustmentId: adj.id })),
          });
        }
        return adj;
      });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.stockAdjustment.delete({ where: { id: entityId } });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      // Basic header update; lines should be synced separately if needed
      return await prisma.stockAdjustment.update({ where: { id: entityId }, data });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync stock transfer (header + lines)
 */
async function syncStockTransfer(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.$transaction(async (tx) => {
        const { lineItems, ...header } = data;
        const transfer = await tx.stockTransfer.create({ data: header });
        if (Array.isArray(lineItems) && lineItems.length) {
          await tx.stockTransferLine.createMany({
            data: lineItems.map((l: any) => ({ ...l, transferId: transfer.id })),
          });
        }
        return transfer;
      });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.stockTransfer.delete({ where: { id: entityId } });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.stockTransfer.update({ where: { id: entityId }, data });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync serial number
 */
async function syncSerialNumber(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.serialNumber.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.serialNumber.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.serialNumber.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync return order (header + lines)
 */
async function syncReturnOrder(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.$transaction(async (tx) => {
        const { lines, ...header } = data;
        const ro = await tx.returnOrder.create({ data: header });
        if (Array.isArray(lines) && lines.length) {
          await tx.returnOrderLine.createMany({
            data: lines.map((l: any) => ({ ...l, returnOrderId: ro.id })),
          });
        }
        return ro;
      });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.returnOrder.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.returnOrder.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync parked order
 */
async function syncParkedOrder(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.parkedOrder.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.parkedOrder.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.parkedOrder.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync exchange order
 */
async function syncExchangeOrder(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.exchangeOrder.create({ data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.exchangeOrder.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown or unsupported operation: ${operation}`);
  }
}

/**
 * Sync payment
 */
async function syncPayment(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.payment.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.payment.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.payment.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync discount
 */
async function syncDiscount(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.discount.create({ data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.discount.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown or unsupported operation: ${operation}`);
  }
}

/**
 * Sync customer group
 */
async function syncCustomerGroup(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.customerGroup.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.customerGroup.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.customerGroup.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}

/**
 * Sync customer address
 */
async function syncCustomerAddress(entityId: string | undefined, operation: string, data: any) {
  switch (operation) {
    case 'CREATE':
      return await prisma.customerAddress.create({ data });
    case 'UPDATE':
      if (!entityId) throw new Error('Entity ID required for UPDATE');
      return await prisma.customerAddress.update({ where: { id: entityId }, data });
    case 'DELETE':
      if (!entityId) throw new Error('Entity ID required for DELETE');
      return await prisma.customerAddress.delete({ where: { id: entityId } });
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }
}
