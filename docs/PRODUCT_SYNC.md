# Product Sync Implementation

This document explains how product creation and updates are synchronized from Local CSU Server (PostgreSQL) to all connected terminals (SQLite databases).

## Overview

When a product is created or updated in the Local CSU Server's PostgreSQL database, it is automatically broadcasted to all connected terminals via WebSocket. Terminals then update their local SQLite databases with this data.

## API Endpoints

### Create Product

**Endpoint:** `POST /api/products`

**Description:** Creates a new product in PostgreSQL and broadcasts it to all terminals

**Request Body:**
```json
{
  "code": "PROD001",
  "name": "Product Name",
  "description": "Product description",
  "isActive": true,
  "trackInventory": false,
  "isTaxable": true,
  "images": "image-url",
  "tags": "tag1, tag2",
  "categoryId": "uuid-here",
  "brandId": "uuid-here",
  "supplierId": "uuid-here",
  "taxCategoryId": "uuid-here",
  "variants": [
    {
      "variantCode": "VAR001",
      "name": "Variant Name",
      "barcode": "1234567890",
      "upc": "9876543210",
      "sku": "SKU001",
      "price": 29.99,
      "costPrice": 20.00,
      "defaultQuantity": 100,
      "isActive": true
    }
  ]
}
```

**Response (201):**
```json
{
  "id": "product-uuid",
  "code": "PROD001",
  "name": "Product Name",
  "description": "Product description",
  "isActive": true,
  "variants": [...],
  "category": {...},
  "brand": {...}
}
```

### Update Product

**Endpoint:** `PATCH /api/products/{id}`

**Description:** Updates an existing product in PostgreSQL and broadcasts changes to all terminals

**Request Body:** (same structure as create, all fields optional)

**Response (200):** Updated product object

## Sync Flow

### 1. Product Creation Flow

```
┌──────────────────────┐
│  Admin/CSU Creates   │
│  Product via API     │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Local CSU Server    │
│  PostgreSQL Database │
│  • Save Product      │
│  • Save Variants     │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Broadcast to All    │
│  Connected Terminals │
│  via WebSocket       │
└──────────┬───────────┘
           │
           ├─────────────────┬─────────────────┐
           ▼                 ▼                 ▼
    ┌──────────┐       ┌──────────┐       ┌──────────┐
    │Terminal 1│       │Terminal 2│       │Terminal 3│
    │ SQLite   │       │ SQLite   │       │ SQLite   │
    │  DB      │       │  DB      │       │  DB      │
    └──────────┘       └──────────┘       └──────────┘
```

### 2. WebSocket Message Format

When a product is created or updated, terminals receive a WebSocket message:

```json
{
  "type": "PRODUCT_CREATED",
  "entityType": "PRODUCT",
  "entityId": "product-uuid",
  "operation": "CREATE",
  "data": {
    "id": "product-uuid",
    "code": "PROD001",
    "name": "Product Name",
    "description": "Product description",
    "variants": [...]
  },
  "timestamp": "2025-01-XX",
  "priority": 7
}
```

### 3. Terminal Handling

Terminals should handle the WebSocket message and update their local SQLite database:

```typescript
// Example terminal handler
ws.on('message', async (message: string) => {
  const data = JSON.parse(message);
  
  if (data.type === 'PRODUCT_CREATED') {
    // Save product to local SQLite database
    await localDatabase.product.create({
      data: data.data,
    });
    
    // Save variants if any
    if (data.data.variants) {
      await localDatabase.productVariant.createMany({
        data: data.data.variants.map(v => ({
          ...v,
          productId: data.entityId,
        })),
      });
    }
    
    console.log('Product synced to local database');
  }
  
  if (data.type === 'PRODUCT_UPDATED') {
    // Update product in local SQLite database
    await localDatabase.product.update({
      where: { id: data.entityId },
      data: data.data,
    });
    
    console.log('Product updated in local database');
  }
});
```

## Features

### Automatic Synchronization
- Products created in PostgreSQL are immediately available in all terminals
- No manual sync needed - changes propagate automatically via WebSocket

### Bidirectional Sync Support
- **CSU → Terminals**: Products created in CSU sync to terminals
- **Terminals → CSU**: Terminals can push local products to CSU (via existing sync routes)
- **Conflict Resolution**: Built-in conflict detection and resolution system

### Real-time Updates
- Instant broadcasting to online terminals
- Offline terminals will receive updates when they come back online
- Priority queue ensures important updates are processed first

### Data Consistency
- Product variants are created atomically with the product
- Transaction-safe operations ensure database integrity
- Transaction rollback on errors prevents partial data

## Testing

### Create a Product

```bash
curl -X POST http://localhost:4700/api/products \
  -H "Content-Type: application/json" \
  -d '{
    "code": "TEST001",
    "name": "Test Product",
    "description": "A test product",
    "isActive": true,
    "trackInventory": true,
    "isTaxable": true,
    "variants": [
      {
        "variantCode": "VAR001",
        "name": "Variant 1",
        "barcode": "123456789",
        "price": 29.99,
        "defaultQuantity": 100
      }
    ]
  }'
```

### Update a Product

```bash
curl -X PATCH http://localhost:4700/api/products/{productId} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Updated Product Name",
    "isActive": false
  }'
```

### Check Product

```bash
curl http://localhost:4700/api/products/{productId}
```

## Swagger Documentation

Full API documentation available at:
- **Local CSU Server**: http://localhost:4700/api-docs
- **Products Section**: http://localhost:4700/api-docs#/Products

## Implementation Details

### Transaction Safety
- Product and variants are created in a single transaction
- If variant creation fails, the entire operation rolls back
- Ensures data consistency between product and variants

### Broadcasting
- Uses `broadcastToAllTerminals()` function to send updates
- Priority 7 ensures product updates are processed with higher priority
- Includes full product data for terminals to apply updates

### Terminal Integration
- Terminals must implement WebSocket message handlers
- Message types: `PRODUCT_CREATED`, `PRODUCT_UPDATED`
- Terminals should save/update local SQLite database on receive

## Related Documentation

- [Sync Flow Guide](./sync-flow.md)
- [CSU Integration Guide](../../backend-proxy/docs/CSU_INTEGRATION.md)
- [API Documentation](http://localhost:4700/api-docs)

