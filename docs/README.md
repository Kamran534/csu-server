# Local CSU Server - Local Central Service Unit

Local server for synchronizing multiple POS terminals in a branch.

## What is Local CSU?

The **Local CSU (Local Central Service Unit)** connects all your POS terminals together, keeping data in sync:

- **Real-time inventory updates** - When Terminal #1 sells items, Terminal #2 and #3 instantly see the updated stock
- **Price changes** - Update prices once in CSU, all terminals get the new prices
- **Customer data** - Customer purchases on any terminal are visible on all terminals
- **Centralized reporting** - View combined sales from all terminals

```
     Terminal #1         Terminal #2         Terminal #3
      (SQLite)            (SQLite)            (SQLite)
          ↓                   ↓                   ↓
          └───────────────────┴───────────────────┘
                              ↓
                        CSU Server
                       (PostgreSQL)
                              ↓
                        Cloud Backend
                         (Optional)
```

## Quick Start

### 1. Install & Configure

```bash
# Install dependencies
cd apps/csu-server
npm install

# Copy environment file
cp .env.example .env
```

Edit `.env`:
```env
DATABASE_URL=postgresql://admin:admin@localhost:5432/csu-db
PORT=3002
WS_PORT=3003
BRANCH_CODE=BRANCH001
BRANCH_NAME="Main Branch"
```

### 2. Setup Database

```bash
# Create PostgreSQL database
createdb csu-db

# Run migrations
npm run prisma:push
```

### 3. Start Server

```bash
npm run dev
```

Server runs on:
- API: http://localhost:3002
- WebSocket: ws://localhost:3003
- Docs: http://localhost:3002/api-docs

## Connect Backend-Proxy Terminals

### Step 1: Register Terminal

```bash
curl -X POST http://localhost:3002/api/terminals \
  -H "Content-Type: application/json" \
  -d '{
    "terminalCode": "TERM001",
    "terminalName": "Checkout Counter 1"
  }'
```

Save the returned `apiKey`!

### Step 2: Configure Backend-Proxy

Add to `apps/backend-proxy/.env`:

```env
CSU_ENABLED=true
CSU_URL=http://192.168.1.100:3002
CSU_WS_URL=ws://192.168.1.100:3003
CSU_TERMINAL_ID=<your-terminal-id>
CSU_API_KEY=<your-api-key>
```

### Step 3: Add Sync Service

Copy the CSU integration service from `SETUP.md` to your backend-proxy.

### Step 4: Push Data to CSU

When an order is created:
```typescript
// Push order to CSU
await csuSync.pushOrder(order);

// Push inventory changes
await csuSync.pushInventoryChange(variantId, -quantity);
```

## How Sync Works

### Scenario: Customer Buys on Terminal #1

```
1. Terminal #1: Create order locally (SQLite)
2. Terminal #1 → CSU: Push order + inventory change
3. CSU: Save to PostgreSQL
4. CSU → Terminal #2, #3: Broadcast inventory update via WebSocket
5. Terminal #2, #3: Update local inventory (SQLite)
```

**Result**: All terminals instantly show reduced inventory!

### Scenario: Update Price from CSU

```
1. Admin: Update price in CSU database
2. CSU → All Terminals: Broadcast price update
3. Terminals: Apply new price locally
4. Terminals → CSU: Acknowledge update
```

**Result**: All terminals now show new price!

### Scenario: Terminal Goes Offline

```
1. Terminal #1: Goes offline
2. Terminal #2: Sells items
3. CSU: Queues updates for Terminal #1
4. Terminal #1: Comes back online
5. Terminal #1 → CSU: Pull queued updates (GET /api/sync/pull)
6. Terminal #1: Apply updates
7. Terminal #1 → CSU: Acknowledge
```

**Result**: Offline terminal catches up when back online!

## Key Features

### Bidirectional Sync
- **Terminal → CSU**: Orders, inventory changes, customers
- **CSU → Terminal**: Price updates, product changes
- **CSU ↔ Cloud**: Optional cloud backend sync

### Conflict Resolution
When two terminals update the same data:
- Version tracking detects conflicts
- Options: Terminal wins, CSU wins, Merge, Manual resolution

### Real-time Updates
- WebSocket connections for instant sync
- HTTP fallback for offline terminals
- Automatic reconnection

### Monitoring
- Terminal status (online/offline)
- Sync statistics
- Conflict tracking
- Sales analytics

## API Endpoints

### Synchronization
- `POST /api/sync/push` - Terminal pushes data
- `GET /api/sync/pull/:terminalId` - Terminal pulls updates
- `POST /api/sync/acknowledge` - Confirm sync success
- `POST /api/sync/broadcast` - CSU broadcasts to all terminals

### Terminal Management
- `POST /api/terminals` - Register terminal
- `GET /api/terminals` - List terminals
- `POST /api/terminals/:id/heartbeat` - Update status

### Dashboard
- `GET /api/dashboard/overview` - Branch statistics
- `GET /api/dashboard/sales-summary` - Sales reports
- `GET /api/dashboard/low-stock` - Low inventory items

Full API docs: http://localhost:3002/api-docs

## Sync Data Types

CSU can sync these entities:
- ✅ **Customers** - Customer profiles and loyalty
- ✅ **Products** - Products and variants
- ✅ **Inventory** - Stock levels across terminals
- ✅ **Orders** - Sales orders with payments
- ✅ **Shifts** - Cash register shifts
- ✅ **Returns** - Return orders

## Database Schema

CSU uses PostgreSQL with these key tables:
- `Terminal` - Registered terminals
- `SyncLog` - All sync operations
- `SyncConflict` - Detected conflicts
- `Customer` - Aggregated customer data
- `Product` - Aggregated product catalog
- `InventoryItem` - Multi-terminal inventory
- `SaleOrder` - All orders from all terminals

View schema: `apps/csu-server/prisma/schema.prisma`

## Monitoring

### Check Terminal Status
```bash
curl http://localhost:3002/api/terminals
```

### Sync Statistics
```bash
curl http://localhost:3002/api/sync/stats
```

### Dashboard Overview
```bash
curl http://localhost:3002/api/dashboard/overview
```

### View Database
```bash
npm run prisma:studio
```

## Production Deployment

### Process Manager
```bash
npm install -g pm2
pm2 start npm --name "csu-server" -- start
pm2 startup
pm2 save
```

### Firewall
Open ports 3002 (HTTP) and 3003 (WebSocket)

### Backups
```bash
pg_dump -U admin csu-db > backup.sql
```

## Troubleshooting

**Terminal shows OFFLINE**
- Check network connectivity
- Verify API key in backend-proxy `.env`
- Check CSU server is running

**Sync not working**
- Verify `CSU_ENABLED=true` in backend-proxy
- Check sync stats: `GET /api/sync/stats`
- View recent syncs: `GET /api/dashboard/recent-syncs`

**WebSocket failed**
- Check port 3003 is accessible
- Verify firewall allows WebSocket connections
- HTTP polling will work as fallback

## Documentation

- **SETUP.md** - Detailed setup guide with code examples
- **API Docs** - http://localhost:3002/api-docs
- **Prisma Studio** - `npm run prisma:studio`

## Tech Stack

- **Node.js** + **TypeScript**
- **Express** - HTTP API
- **WebSocket** - Real-time sync
- **PostgreSQL** - Central database
- **Prisma** - ORM
- **Zod** - Validation
- **Swagger** - API documentation

## License

ISC
