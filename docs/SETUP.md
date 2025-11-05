# CSU Server Setup & Backend-Proxy Integration

## Quick Setup

### 1. Install Dependencies

```bash
cd apps/csu-server
npm install
```

### 2. Configure Database

Create `.env` file:

```bash
cp .env.example .env
```

Edit `.env` with your PostgreSQL credentials:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=admin
DB_PASS=admin
DB_NAME=csu-db
DATABASE_URL=postgresql://admin:admin@localhost:5432/csu-db

PORT=3002
WS_PORT=3003

BRANCH_CODE=BRANCH001
BRANCH_NAME="Main Branch"
```

### 3. Setup PostgreSQL

```bash
# Create database
createdb csu-db

# Run migrations
npm run prisma:push

# (Optional) Open Prisma Studio to view data
npm run prisma:studio
```

### 4. Start CSU Server

```bash
# Development
npm run dev

# Production
npm start
```

Server will run on:
- **HTTP API**: http://localhost:3002
- **WebSocket**: ws://localhost:3003
- **API Docs**: http://localhost:3002/api-docs

---

## Backend-Proxy Integration

### Architecture

```
Backend-Proxy (Terminal #1)  ←→  CSU Server  ←→  Backend-Proxy (Terminal #2)
    (SQLite)                  (PostgreSQL)              (SQLite)
```

### Step 1: Register Terminal with CSU

Use the CSU API to register each terminal:

```bash
curl -X POST http://localhost:3002/api/terminals \
  -H "Content-Type: application/json" \
  -d '{
    "terminalCode": "TERM001",
    "terminalName": "Checkout Counter 1"
  }'
```

**Response:**
```json
{
  "id": "abc-123-uuid",
  "terminalCode": "TERM001",
  "apiKey": "64-character-api-key-here",
  "status": "OFFLINE",
  "message": "Terminal registered successfully. Please save the API key securely."
}
```

⚠️ **Save the `apiKey` - you cannot retrieve it later!**

### Step 2: Configure Backend-Proxy

Add to `apps/backend-proxy/.env`:

```env
# CSU Configuration
CSU_ENABLED=true
CSU_URL=http://192.168.1.100:3002
CSU_WS_URL=ws://192.168.1.100:3003
CSU_TERMINAL_ID=abc-123-uuid
CSU_API_KEY=64-character-api-key-here
```

> **Note**: Replace `192.168.1.100` with your CSU server's IP address

### Step 3: Add CSU Integration Service to Backend-Proxy

Create `apps/backend-proxy/src/services/csu-sync.service.ts`:

```typescript
import WebSocket from 'ws';
import axios from 'axios';
import { prisma } from '../server';

class CSUSyncService {
  private ws?: WebSocket;
  private csuUrl = process.env.CSU_URL;
  private csuWsUrl = process.env.CSU_WS_URL;
  private terminalId = process.env.CSU_TERMINAL_ID;
  private apiKey = process.env.CSU_API_KEY;

  async initialize() {
    if (!process.env.CSU_ENABLED) return;

    // Connect to CSU via WebSocket
    this.connectWebSocket();

    // Start periodic sync fallback
    setInterval(() => this.pullUpdates(), 60000);
  }

  private connectWebSocket() {
    this.ws = new WebSocket(this.csuWsUrl!);

    this.ws.on('open', () => {
      console.log('[CSU] Connected');
      // Authenticate
      this.ws!.send(JSON.stringify({
        type: 'AUTH',
        apiKey: this.apiKey,
      }));

      // Send heartbeat every 30s
      setInterval(() => {
        this.ws!.send(JSON.stringify({ type: 'HEARTBEAT' }));
      }, 30000);
    });

    this.ws.on('message', (data) => {
      const message = JSON.parse(data.toString());
      this.handleMessage(message);
    });

    this.ws.on('close', () => {
      console.log('[CSU] Disconnected, reconnecting...');
      setTimeout(() => this.connectWebSocket(), 5000);
    });
  }

  private async handleMessage(message: any) {
    switch (message.type) {
      case 'AUTH_SUCCESS':
        console.log('[CSU] Authenticated');
        break;

      case 'SYNC_UPDATE':
        // CSU is sending an update
        await this.applyUpdate(message);
        break;

      case 'INVENTORY_UPDATE':
        // Another terminal sold items
        await this.applyInventoryUpdate(message.data);
        break;
    }
  }

  // Push order to CSU when created
  async pushOrder(order: any) {
    try {
      await axios.post(`${this.csuUrl}/api/sync/push`, {
        terminalId: this.terminalId,
        data: [{
          entityType: 'SALE_ORDER',
          entityId: order.id,
          operation: 'CREATE',
          data: order,
          sourceTimestamp: new Date().toISOString(),
        }],
      });
      console.log('[CSU] Order pushed:', order.orderNumber);
    } catch (error) {
      console.error('[CSU] Failed to push order:', error);
    }
  }

  // Push inventory change
  async pushInventoryChange(variantId: string, quantityDelta: number) {
    try {
      const inventory = await prisma.inventoryItem.findFirst({
        where: { variantId },
      });

      if (!inventory) return;

      await axios.post(`${this.csuUrl}/api/sync/push`, {
        terminalId: this.terminalId,
        data: [{
          entityType: 'INVENTORY_ITEM',
          entityId: inventory.id,
          operation: 'UPDATE',
          data: { quantityDelta },
          sourceTimestamp: new Date().toISOString(),
        }],
      });

      console.log(`[CSU] Inventory pushed: ${quantityDelta} units`);
    } catch (error) {
      console.error('[CSU] Failed to push inventory:', error);
    }
  }

  // Pull updates from CSU
  private async pullUpdates() {
    try {
      const response = await axios.get(
        `${this.csuUrl}/api/sync/pull/${this.terminalId}?limit=50`
      );

      const updates = response.data.value || [];
      if (updates.length === 0) return;

      console.log(`[CSU] Pulled ${updates.length} updates`);

      for (const update of updates) {
        await this.applyUpdate(update);
      }

      // Acknowledge
      await axios.post(`${this.csuUrl}/api/sync/acknowledge`, {
        terminalId: this.terminalId,
        syncLogIds: updates.map((u: any) => u.id),
      });
    } catch (error) {
      console.error('[CSU] Failed to pull updates:', error);
    }
  }

  // Apply update from CSU
  private async applyUpdate(update: any) {
    const { entityType, entityId, operation, data } = update;

    try {
      switch (entityType) {
        case 'PRODUCT':
          if (operation === 'UPDATE') {
            await prisma.product.upsert({
              where: { id: entityId },
              create: JSON.parse(data),
              update: JSON.parse(data),
            });
          }
          break;

        case 'PRODUCT_VARIANT':
          if (operation === 'UPDATE') {
            const variantData = JSON.parse(data);
            await prisma.productVariant.update({
              where: { id: entityId },
              data: variantData,
            });
            console.log('[CSU] Price updated:', variantData.price);
          }
          break;

        case 'INVENTORY_ITEM':
          const invData = JSON.parse(data);
          if (invData.quantityDelta !== undefined) {
            await prisma.inventoryItem.update({
              where: { id: entityId },
              data: {
                quantityOnHand: { increment: invData.quantityDelta },
                quantityAvailable: { increment: invData.quantityDelta },
              },
            });
            console.log('[CSU] Inventory updated:', invData.quantityDelta);
          }
          break;
      }
    } catch (error) {
      console.error('[CSU] Failed to apply update:', error);
    }
  }

  private async applyInventoryUpdate(items: any[]) {
    for (const item of items) {
      await this.applyUpdate(item);
    }
  }
}

export const csuSync = new CSUSyncService();
```

### Step 4: Initialize CSU Sync in Backend-Proxy

Update `apps/backend-proxy/src/server.ts`:

```typescript
import { csuSync } from './services/csu-sync.service';

// After Prisma connection
await csuSync.initialize();
console.log('[CSU] Sync service initialized');
```

### Step 5: Trigger Sync on Events

#### When Order is Created:

```typescript
// In your order controller
const order = await prisma.saleOrder.create({ data: orderData });

// Push to CSU
if (process.env.CSU_ENABLED) {
  await csuSync.pushOrder(order);
}
```

#### When Inventory Changes:

```typescript
// After order line items are created
for (const line of orderLines) {
  await csuSync.pushInventoryChange(line.variantId, -line.quantity);
}
```

---

## Sync Flow Examples

### Example 1: Customer Makes Purchase on Terminal #1

1. **Terminal #1** creates order locally
2. **Terminal #1** pushes order + inventory change to CSU
3. **CSU** saves order to PostgreSQL
4. **CSU** broadcasts inventory change to all terminals
5. **Terminal #2 & #3** receive update and reduce inventory locally

```
Terminal #1:  Sold 5 units of Product A
    ↓ Push to CSU
CSU:  Updates central inventory (quantityDelta: -5)
    ↓ Broadcast to other terminals
Terminal #2:  Receives update, reduces local inventory by 5
Terminal #3:  Receives update, reduces local inventory by 5
```

### Example 2: Price Update from CSU

1. Admin updates price in CSU database
2. CSU broadcasts price update to all terminals
3. Terminals receive and apply price change

```
CSU Admin:  Update Product A price to $29.99
    ↓ POST /api/sync/broadcast
CSU:  Creates sync logs for all terminals
    ↓ Send via WebSocket
Terminal #1, #2, #3:  Receive and update local price
    ↓ Acknowledge sync
CSU:  Marks sync as completed
```

### Example 3: Offline Terminal Syncs Later

1. Terminal goes offline
2. Other terminals make changes
3. CSU queues updates for offline terminal
4. Terminal comes online and pulls updates

```
Terminal #1:  Goes offline (network issue)
Terminal #2:  Sells items, inventory updated in CSU
    ↓ CSU queues update for Terminal #1
Terminal #1:  Comes online
    ↓ Pulls updates via GET /api/sync/pull/:terminalId
Terminal #1:  Applies queued updates
    ↓ Acknowledges sync
CSU:  Marks as completed
```

---

## Testing the Integration

### 1. Check Terminal Status

```bash
curl http://localhost:3002/api/terminals
```

### 2. Monitor Sync Activity

```bash
curl http://localhost:3002/api/sync/stats
```

### 3. View Dashboard

```bash
curl http://localhost:3002/api/dashboard/overview
```

### 4. Check Backend-Proxy Logs

You should see:
```
[CSU] Sync service initialized
[CSU] Connected
[CSU] Authenticated
[CSU] Order pushed: SO25102700001
[CSU] Inventory pushed: -5 units
[CSU] Pulled 3 updates
[CSU] Price updated: 29.99
```

---

## Troubleshooting

### Terminal Shows OFFLINE

- Verify CSU server is running
- Check network connectivity between terminal and CSU
- Verify API key is correct
- Check backend-proxy logs for connection errors

### Sync Not Working

- Verify `CSU_ENABLED=true` in backend-proxy
- Check CSU sync stats: `GET /api/sync/stats`
- View recent sync logs: `GET /api/dashboard/recent-syncs`
- Check for conflicts: `GET /api/sync/conflicts`

### WebSocket Connection Failed

- Verify WebSocket port 3003 is accessible
- Check firewall rules
- Try HTTP fallback (periodic pull)

---

## API Reference

Full API documentation available at: **http://localhost:3002/api-docs**

### Key Endpoints:

- `POST /api/sync/push` - Push data to CSU
- `GET /api/sync/pull/:terminalId` - Pull updates from CSU
- `POST /api/sync/acknowledge` - Acknowledge successful sync
- `POST /api/sync/broadcast` - Broadcast update to all terminals
- `GET /api/terminals` - List terminals
- `GET /api/dashboard/overview` - Dashboard stats

---

## Production Deployment

### 1. Use Process Manager

```bash
npm install -g pm2
pm2 start npm --name "csu-server" -- start
pm2 startup
pm2 save
```

### 2. Configure Firewall

Open ports:
- `3002` - HTTP API
- `3003` - WebSocket

### 3. Database Backups

```bash
# Daily backup
pg_dump -U admin csu-db > backup_$(date +%Y%m%d).sql
```

### 4. Network Configuration

Ensure all terminals can reach CSU server:
```bash
ping 192.168.1.100
telnet 192.168.1.100 3002
telnet 192.168.1.100 3003
```

---

## Support

For issues and questions:
- Check API docs: http://localhost:3002/api-docs
- View sync logs: `npm run prisma:studio`
- Check server logs in console
