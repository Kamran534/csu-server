## CSU Server API Sample Data (for Swagger Try-It-Out)

Use these minimal JSON payloads directly in Swagger to test the endpoints. Replace placeholder IDs like `<terminalId>`, `<productId>`, `<locationId>` with real UUIDs from your DB where needed.

### Health (/api/health)

- GET: no body required

### Terminals (/api/terminals)

- Register
```json
{
  "terminalCode": "TERM-001",
  "terminalName": "Front Counter 1",
  "locationId": "<locationId>",
  "macAddress": "00:1B:44:11:3A:B7",
  "registeredBy": "admin"
}
```

- Update (/api/terminals/{id})
```json
{
  "terminalName": "Front Counter 1 - Renamed",
  "locationId": "<locationId>",
  "isActive": true
}
```

- Heartbeat (/api/terminals/{id}/heartbeat)
```json
{
  "version": "1.0.0"
}
```

### Synchronization (/api/sync)

- Push (/api/sync/push)
```json
{
  "terminalId": "<terminalId>",
  "data": [
    {
      "entityType": "PRODUCT",
      "operation": "CREATE",
      "data": {
        "code": "PRD-0001",
        "name": "Wireless Mouse",
        "isActive": true
      },
      "sourceTimestamp": "2025-10-28T10:00:00.000Z"
    },
    {
      "entityType": "SALE_ORDER",
      "operation": "CREATE",
      "data": {
        "orderNumber": "SO25102800001",
        "locationId": "<locationId>",
        "total": 105.0
      }
    }
  ]
}
```

- Acknowledge (/api/sync/acknowledge)
```json
{
  "terminalId": "<terminalId>",
  "syncLogIds": ["<syncLogId1>", "<syncLogId2>"]
}
```

- Report Failure (/api/sync/failed)
```json
{
  "syncLogId": "<syncLogId>",
  "terminalId": "<terminalId>",
  "error": "Constraint violation on product variant"
}
```

- Resolve Conflict (/api/sync/conflicts/{id}/resolve)
```json
{
  "resolution": "TERMINAL_WINS",
  "resolvedBy": "admin"
}
```

- Broadcast (/api/sync/broadcast)
```json
{
  "entityType": "PRODUCT_VARIANT",
  "entityId": "<variantId>",
  "operation": "UPDATE",
  "data": { "price": 29.99 },
  "priority": 7
}
```

### Products (/api/products)

- Create
```json
{
  "code": "PRD-0002",
  "name": "USB-C Cable 1m",
  "description": "Fast charge, braided",
  "type": "SIMPLE",
  "isActive": true,
  "imageUrl": null,
  "variants": [
    { "sku": "USBC-1M-BLK", "name": "USB-C Cable 1m Black", "price": 9.99 }
  ]
}
```

- Update (/api/products/{id})
```json
{
  "name": "USB-C Cable 1m (Updated)",
  "description": "Fast charge, braided, reinforced connectors",
  "isActive": true
}
```

- Find by Barcode (/api/products/barcode/{barcode})
```json
{}
```

### Orders (/api/orders)

- Find by Number (/api/orders/number/{orderNumber})
```json
{}
```

### Inventory (Aggregated) (/api/inventory)

- List Adjustments (/api/inventory/adjustments)
```json
{}
```

- List Transfers (/api/inventory/transfers)
```json
{}
```

### Helpful GETs

- Health: `/api/health`
- Terminals: `/api/terminals?status=ONLINE`
- Terminal by ID: `/api/terminals/{id}`
- Sync pull: `/api/sync/pull/{terminalId}?limit=50`
- Sync stats: `/api/sync/stats?terminalId={terminalId}`
- Products: `/api/products?take=20&skip=0&search=cable`
- Product by ID: `/api/products/{id}`
- Product by barcode: `/api/products/barcode/{barcode}`
- Orders: `/api/orders?locationId={locationId}&status=COMPLETED`
- Order by ID: `/api/orders/{id}`
- Order by number: `/api/orders/number/{orderNumber}`
- Inventory: `/api/inventory/adjustments`, `/api/inventory/transfers`


