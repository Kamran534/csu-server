# Backend-Proxy ↔ CSU Synchronization Flow

Complete visual guide to understanding how data flows between Backend-Proxy (Terminal) and CSU-Server.

## Table of Contents

1. [Overview](#overview)
2. [User Request Flow](#user-request-flow)
3. [Background Sync Process](#background-sync-process)
4. [Offline Scenario](#offline-scenario)
5. [Reconnection & Auto-Sync](#reconnection--auto-sync)
6. [Real-time Updates](#real-time-updates)
7. [Verification Steps](#verification-steps)
8. [Examples by Entity](#examples-by-entity)

---

## Overview

```
┌──────────────────────────────────────────────────────────┐
│                    USER / WEB APPLICATION                │
│                  (http://localhost:4200)                 │
└──────────────────────────┬───────────────────────────────┘
                           │
                           │ HTTP REST API
                           ↓
┌──────────────────────────────────────────────────────────┐
│              BACKEND-PROXY (Terminal - Port 3001)        │
├──────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │   Product    │  │   Customer   │  │     Order    │    │
│  │ Controllers  │  │ Controllers  │  │  Controllers │    │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘    │
│         │                 │                 │            │
└─────────┼─────────────────┼─────────────────┴────────────┘
          │                 │
          ↓                 ↓
┌──────────────────────────────────────────────────────────┐
│                    SQLite Local Database                 │
│                  • Products, Customers, Orders           │
│                  • SyncQueue (PENDING items)             │
└──────────────────────────┬───────────────────────────────┘
                           │
                           │
┌──────────────────────────┴───────────────────────────────┐
│       ┌─────────────────┐  ┌─────────────────┐           │ 
│       │  Sync Queue     │  │  WebSocket      │           │
│       │  Manager        │  │  Client         │           │
│       │  (30s interval) │  │  (Real-time)    │           │
│       └────────┬────────┘  └────────┬────────┘           │
└────────────────┼────────────────────┼────────────────────┘
                 │                    │
                 │   HTTP Push/Pull   │
                 │     WebSocket      │
                 ↓                    ↓
┌──────────────────────────────────────────────────────────┐
│           CSU-SERVER (Central - Port 4700/4701)          │
├──────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────┐ │
│  │         PostgreSQL Central Database                 │ │
│  │  • Products, Customers, Orders (All Terminals)      │ │
│  │  • SyncLog (Track all sync operations)              │ │
│  │  • SyncConflict (Conflict resolution)               │ │
│  └─────────────────────────────────────────────────────┘ │
│                           │                              │
└───────────────────────────┼──────────────────────────────┘
                            │
                            │
┌───────────────────────────┴──────────────────────────────┐
│        ┌─────────────────┐  ┌─────────────────┐          │
│        │  Sync Service   │  │  WebSocket      │          │
│        │  (Conflict      │  │  Server         │          │
│        │   Detection)    │  │  (Broadcast)    │          │
│        └─────────────────┘  └─────────────────┘          │
└──────────────────────────────────────────────────────────┘
                            │
                            │ Sync to other terminals
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    OTHER TERMINALS                          │
│              (Backend-Proxy 2, 3, ...)                      │
│             Receive updates via HTTP Pull + WebSocket       │
└─────────────────────────────────────────────────────────────┘
```

---

## User Request Flow

### Scenario: User Creates a Product

```
┌─────────────────────────────────────────────────────────────┐
│ STEP 1: USER REQUEST                                        │
└─────────────────────────────────────────────────────────────┘

User Action:
POST http://localhost:3001/api/products
Content-Type: application/json

{
  "name": "New Wireless Mouse",
  "productCode": "MOUSE-001",
  "retailPrice": 29.99,
  "description": "Ergonomic wireless mouse"
}

          │
          │ HTTP POST Request
          ↓

┌─────────────────────────────────────────────────────────────┐
│ STEP 2: BACKEND-PROXY PROCESSING (IMMEDIATE)                │
└─────────────────────────────────────────────────────────────┘

File:
src/controllers/product.controller.ts:188

[1] Save to SQLite Database ✅
    ┌──────────────────────────────────────┐
    │ prisma.product.create({              │
    │   data: {                            │
    │     id: "uuid-123",                  │
    │     name: "New Wireless Mouse",      │
    │     productCode: "MOUSE-001",        │
    │     retailPrice: 29.99,              │
    │     ...                              │
    │   }                                  │
    │ })                                   │
    └──────────────────────────────────────┘
    Result: Product saved in local SQLite
    Time: ~5-10ms

          │
          ↓

[2] Enqueue for CSU Sync ✅
    File:
    src/controllers/product.controller.ts:192

    ┌──────────────────────────────────────┐
    │ syncQueueManager.enqueue({           │
    │   entityType: 'PRODUCT',             │
    │   entityId: 'uuid-123',              │
    │   operation: 'CREATE',               │
    │   data: { /* full product */ },      │
    │   status: 'PENDING'                  │
    │ })                                   │
    └──────────────────────────────────────┘

    SQLite SyncQueue Table:
    ┌──────────┬─────────────┬───────────┬─────────────┬─────────────┐
    │    id    │ entityType  │ operation │   status    │  timestamp  │
    ├──────────┼─────────────┼───────────┼─────────────┼─────────────┤
    │ sync-001 │   PRODUCT   │  CREATE   │   PENDING   │ 2025-01-15  │
    └──────────┴─────────────┴───────────┴─────────────┴─────────────┘

    Result: Queued for sync
    Time: ~2-3ms

          │
          ↓

[3] Response to User ✅
    HTTP 201 Created
    {
      "id": "uuid-123",
      "name": "New Wireless Mouse",
      "productCode": "MOUSE-001",
      "retailPrice": 29.99,
      "createdAt": "2025-01-15T10:30:00Z",
      ...
    }

    Total Time: ~10-15ms
    User Experience: INSTANT ⚡

┌─────────────────────────────────────────────────────────────┐
│ KEY POINT: User gets immediate response!                    │
│ Product is saved locally and will sync in background.       │
└─────────────────────────────────────────────────────────────┘
```

---

## Background Sync Process

```
┌─────────────────────────────────────────────────────────────┐
│ BACKGROUND SYNC CYCLE (Every 30 seconds)                    │
└─────────────────────────────────────────────────────────────┘

File: src/services/sync-queue.service.ts:80

Timer: setInterval(() => processPendingQueue(), 30000)

          │
          ↓

┌───────────────────────────────────────┐
│ [1] Check CSU Health                  │
│                                       │
│ GET http://localhost:4700/api/health  │
└───────────────┬───────────────────────┘
                │
        ┌───────┴────────┐
        │                │
        ↓                ↓
    ┌───────┐      ┌──────────┐
    │ ONLINE│      │ OFFLINE  │
    └───┬───┘      └────┬─────┘
        │               │
        │               └──→ Skip sync, retry in 30s
        ↓

┌───────────────────────────────────────┐
│ [2] Fetch Pending Items               │
│                                       │
│ SELECT * FROM SyncQueue               │
│ WHERE status = 'PENDING'              │
│ ORDER BY timestamp ASC                │
│ LIMIT 50                              │
└───────────────┬───────────────────────┘
                │
                ↓
        Found 5 PENDING items:

┌──────────┬─────────────┬───────────┐
│    id    │ entityType  │ operation │
├──────────┼─────────────┼───────────┤
│ sync-001 │   PRODUCT   │  CREATE   │
│ sync-002 │   CUSTOMER  │  CREATE   │
│ sync-003 │   ORDER     │  CREATE   │
│ sync-004 │   PRODUCT   │  UPDATE   │
│ sync-005 │   CUSTOMER  │  UPDATE   │
└──────────┴─────────────┴───────────┘
                │
                ↓
┌───────────────────────────────────────┐
│ [3] Mark as SYNCING                   │
│                                       │
│ UPDATE SyncQueue                      │
│ SET status = 'SYNCING'                │
│ WHERE id IN (...)                     │
└───────────────┬───────────────────────┘
                │
                ↓
┌───────────────────────────────────────┐
│ [4] Prepare Batch                     │
│                                       │
│ const syncData = [                    │
│   {                                   │
│     entityType: 'PRODUCT',            │
│     operation: 'CREATE',              │
│     data: { ...productData }          │
│   },                                  │
│   { ...4 more items }                 │
│ ]                                     │
└───────────────┬───────────────────────┘
                │
                ↓
┌───────────────────────────────────────────────┐
│ [5] Push to CSU                               │
│                                                │
│ POST http://localhost:4700/api/sync/push      │
│ Content-Type: application/json                │
│ Authorization: Bearer {CSU_API_KEY}           │
│ X-Terminal-Id: {CSU_TERMINAL_ID}              │
│                                                │
│ {                                              │
│   "terminalId": "terminal-uuid",               │
│   "data": [ ...5 items... ]                   │
│ }                                              │
└────────────────┬──────────────────────────────┘
                 │
                 ↓
┌───────────────────────────────────────┐
│ CSU-SERVER PROCESSING                 │
├───────────────────────────────────────┤
│ File: csu-server/src/controllers/       │
│       sync.controller.ts              │
│                                       │
│ For each item:                        │
│  1. Validate data                     │
│  2. Check for conflicts               │
│  3. Apply to PostgreSQL               │
│  4. Create SyncLog                    │
│  5. Broadcast to other terminals      │
└───────────────┬───────────────────────┘
                │
                ↓
         Response:
         {
           "success": true,
           "syncedCount": 5,
           "failedCount": 0
         }
                 │
                 ↓
┌───────────────────────────────────────┐
│ [6] Update Queue Status               │
│                                       │
│ UPDATE SyncQueue                      │
│ SET status = 'SYNCED',                │
│     syncedAt = NOW()                  │
│ WHERE id IN (...)                     │
└───────────────────────────────────────┘

Result: All 5 items successfully synced! ✅

┌─────────────────────────────────────────────────────────────┐
│  Queue Status After:                                        │
│  PENDING: 0 | SYNCING: 0 | SYNCED: 5 | FAILED: 0            │
└─────────────────────────────────────────────────────────────┘
```

---

## Offline Scenario

```
┌─────────────────────────────────────────────────────────────┐
│ SCENARIO: CSU Server is Offline                             │
└─────────────────────────────────────────────────────────────┘

Time: T+0 seconds
─────────────────────────────────────────────────────────────

User creates 3 products via Backend-Proxy:

Product 1: ✅ Saved to SQLite → Queued (PENDING)
Product 2: ✅ Saved to SQLite → Queued (PENDING)
Product 3: ✅ Saved to SQLite → Queued (PENDING)

SQLite State:
┌──────────────────────────┬─────────────────────────┐
│ Products Table           │ SyncQueue Table         │
├──────────────────────────┼─────────────────────────┤
│ • Product 1              │ • sync-001 (PENDING)    │
│ • Product 2              │ • sync-002 (PENDING)    │
│ • Product 3              │ • sync-003 (PENDING)    │
└──────────────────────────┴─────────────────────────┘

User Experience: All operations work normally! ✅


Time: T+30 seconds (First Sync Attempt)
─────────────────────────────────────────────────────────────

Sync Queue Manager wakes up:

[1] Health Check:
    GET http://localhost:4700/api/health
    Result: ❌ Connection refused / Timeout

[2] Decision:
    CSU is OFFLINE → Skip sync
    Keep items in PENDING state
    Log: "CSU server is not available"

[3] Schedule retry in 30 seconds


Time: T+60 seconds (Second Sync Attempt)
─────────────────────────────────────────────────────────────

Sync Queue Manager wakes up again:

[1] Health Check:
    GET http://localhost:4700/api/health
    Result: ❌ Still offline

[2] Decision:
    Keep items PENDING
    Retry in 30s

SQLite State (Still intact):
┌──────────────────────────┬─────────────────────────┐
│ Products Table           │ SyncQueue Table         │
├──────────────────────────┼─────────────────────────┤
│ • Product 1              │ • sync-001 (PENDING)    │
│ • Product 2              │ • sync-002 (PENDING)    │
│ • Product 3              │ • sync-003 (PENDING)    │
└──────────────────────────┴─────────────────────────┘

Meanwhile... User creates 2 more products:

Product 4: ✅ Saved to SQLite → Queued (PENDING)
Product 5: ✅ Saved to SQLite → Queued (PENDING)

Queue now has 5 PENDING items waiting for CSU


Time: T+90 seconds (Third Sync Attempt)
─────────────────────────────────────────────────────────────

[1] Health Check:
    GET http://localhost:4700/api/health
    Result: ❌ Still offline

[2] All 5 items remain PENDING

┌─────────────────────────────────────────────────────────────┐
│ KEY POINTS:                                                 │
│ • No data loss - everything saved in local SQLite           │
│ • User operations continue normally                         │
│ • Queue persists across restarts                            │
│ • Automatic retry every 30 seconds                          │
└─────────────────────────────────────────────────────────────┘
```

---

## Reconnection & Auto-Sync

```
┌─────────────────────────────────────────────────────────────┐
│ SCENARIO: CSU Server Comes Back Online                      │
└─────────────────────────────────────────────────────────────┘

Time: T+120 seconds
─────────────────────────────────────────────────────────────

Admin starts CSU-Server:
$ cd apps/csu-server
$ npm run dev

CSU Server: ✅ Running on port 4700


Time: T+150 seconds (Next Sync Cycle)
─────────────────────────────────────────────────────────────

Sync Queue Manager wakes up:

[1] Health Check:
    GET http://localhost:4700/api/health
    Result: ✅ 200 OK { "status": "ok" }

    Log: "CSU Server is reachable" ✅

[2] Fetch ALL Pending Items:

    Query: SELECT * FROM SyncQueue
           WHERE status = 'PENDING'
           ORDER BY timestamp ASC
           LIMIT 50

    Found: 5 items
    ┌──────────┬─────────────┬───────────┬─────────────┬─────────────┐
    │    id    │ entityType  │ operation │   status    │  timestamp  │
    ├──────────┼─────────────┼───────────┼─────────────┼─────────────┤
    │ sync-001 │   PRODUCT   │  CREATE   │   PENDING   │ T+0 sec     │
    │ sync-002 │   PRODUCT   │  CREATE   │   PENDING   │ T+0 sec     │
    │ sync-003 │   PRODUCT   │  CREATE   │   PENDING   │ T+0 sec     │
    │ sync-004 │   PRODUCT   │  CREATE   │   PENDING   │ T+60 sec    │
    │ sync-005 │   PRODUCT   │  CREATE   │   PENDING   │ T+60 sec    │
    └──────────┴─────────────┴───────────┴─────────────┴─────────────┘

[3] Mark as SYNCING:
    UPDATE SyncQueue SET status = 'SYNCING' WHERE id IN (...)

[4] Batch Push to CSU:
    POST http://localhost:4700/api/sync/push
    {
      "terminalId": "terminal-uuid",
      "data": [
        {
          "entityType": "PRODUCT",
          "entityId": "product-1-uuid",
          "operation": "CREATE",
          "data": { "name": "Product 1", ... }
        },
        { ...item 2... },
        { ...item 3... },
        { ...item 4... },
        { ...item 5... }
      ]
    }

            │
            ↓

┌───────────────────────────────────────────────┐
│ CSU-SERVER PROCESSING                         │
└───────────────────────────────────────────────┘

For each of 5 products:
  [1] Validate data ✅
  [2] Check conflicts (none for CREATE) ✅
  [3] Insert into PostgreSQL:
      INSERT INTO Product VALUES (...)
  [4] Create SyncLog entry:
      INSERT INTO SyncLog (
        direction: 'TERMINAL_TO_CSU',
        entityType: 'PRODUCT',
        status: 'COMPLETED'
      )
  [5] Broadcast to other terminals via WebSocket:
      ws.send({ type: 'SYNC_DATA', entityType: 'PRODUCT' })

Response to Backend-Proxy:
{
  "success": true,
  "syncedCount": 5,
  "failedCount": 0,
  "conflicts": []
}

            │
            ↓

┌───────────────────────────────────────────────┐
│ BACKEND-PROXY COMPLETION                      │
└───────────────────────────────────────────────┘

[5] Mark as SYNCED:
    UPDATE SyncQueue
    SET status = 'SYNCED', syncedAt = NOW()
    WHERE id IN (sync-001, sync-002, sync-003, sync-004, sync-005)

[6] Log Success:
    ✅ Synced 5 items, 0 failed
    ✅ Connection restored
    ✅ Queue cleared

Final State:
┌──────────────────────────┬─────────────────────────┐
│ SQLite (Backend-Proxy)   │ PostgreSQL (CSU)        │
├──────────────────────────┼─────────────────────────┤
│ • Product 1              │ • Product 1             │
│ • Product 2              │ • Product 2             │
│ • Product 3              │ • Product 3             │
│ • Product 4              │ • Product 4             │
│ • Product 5              │ • Product 5             │
└──────────────────────────┴─────────────────────────┘

SyncQueue Status:
PENDING: 0 | SYNCING: 0 | SYNCED: 5 | FAILED: 0

┌─────────────────────────────────────────────────────────────┐
│ ALL DATA SYNCHRONIZED AUTOMATICALLY!                        │
│ • No manual intervention needed                             │
│ • No data loss                                              │
│ • All 5 products now available on all terminals             │
└─────────────────────────────────────────────────────────────┘
```

---

## Real-time Updates

```
┌─────────────────────────────────────────────────────────────┐
│ SCENARIO: Another Terminal Creates a Product                │
└─────────────────────────────────────────────────────────────┘

Terminal 2 (Port 3011) creates Product X
        │
        ↓
┌─────────────────────────────┐
│ Terminal 2 Backend-Proxy    │
├─────────────────────────────┤
│ 1. Save to local SQLite     │
│ 2. Queue for CSU sync       │
│ 3. Push to CSU              │
└──────────────┬──────────────┘
               │
               ↓
┌─────────────────────────────────────────────────────────────┐
│ CSU-SERVER Receives Product X                               │
├─────────────────────────────────────────────────────────────┤
│ 1. Save to PostgreSQL                                       │
│ 2. Create SyncLog for Terminal 1 (our terminal)             │
│ 3. Broadcast via WebSocket to all connected terminals:      │
│                                                             │
│    ws.broadcast({                                           │
│      type: 'SYNC_DATA',                                     │
│      entityType: 'PRODUCT',                                 │
│      sourceTerminal: 'terminal-2-uuid'                      │
│    })                                                       │
└──────────────┬──────────────────────────────────────────────┘
               │
               │ WebSocket Message
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Terminal 1 (Our Backend-Proxy) - WebSocket Client           │
│ File: src/services/csu-websocket.service.ts:128             │
├─────────────────────────────────────────────────────────────┤
│ onMessage() receives:                                       │
│ {                                                           │
│   "type": "SYNC_DATA",                                      │
│   "entityType": "PRODUCT",                                  │
│   "sourceTerminal": "terminal-2-uuid"                       │
│ }                                                           │
│                                                             │
│ Action: Trigger immediate pull from CSU                     │
│         await syncQueueManager.pullFromCSU()                │
└──────────────┬──────────────────────────────────────────────┘
               │
               ↓
┌──────────────────────────────────────────────────────────────────┐
│ Pull Updates from CSU                                            │
├──────────────────────────────────────────────────────────────────┤
│ GET http://localhost:4700/api/sync/pull/terminal-1-uuid?limit=50 │
│                                                                  │
│ Response:                                                        │
│ {                                                                │
│   "value": [                                                     │
│     {                                                            │
│       "id": "sync-log-123",                                      │
│       "entityType": "PRODUCT",                                   │
│       "entityId": "product-x-uuid",                              │
│       "operation": "CREATE",                                     │
│       "data": "{\"id\":\"product-x-uuid\",\"name\":...}",        │
│       "status": "PROCESSING",                                    │
│       "priority": 7                                              │
│     }                                                            │
│   ],                                                             │
│   "count": 1                                                     │
│ }                                                                │
└───────────────────────┬──────────────────────────────────────────┘
                        │
                        ↓
┌─────────────────────────────────────────────────────────────┐
│ Apply Update Locally                                        │
│ File: src/services/sync-queue.service.ts:233                │
├─────────────────────────────────────────────────────────────┤
│ const data = JSON.parse(item.data)                          │
│                                                             │
│ await prisma.product.upsert({                               │
│   where: { id: "product-x-uuid" },                          │
│   create: data,                                             │
│   update: data                                              │
│ })                                                          │
│                                                             │
│ Result: Product X now in local SQLite                       │
└──────────────┬──────────────────────────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────────────────────────┐
│ Acknowledge to CSU                                          │
├─────────────────────────────────────────────────────────────┤
│ POST http://localhost:4700/api/sync/acknowledge             │
│ {                                                           │
│   "syncLogIds": ["sync-log-123"],                           │
│   "status": "COMPLETED"                                     │
│ }                                                           │
│                                                             │
│ CSU marks sync log as COMPLETED                             │
└─────────────────────────────────────────────────────────────┘

Timeline:
───────────────────────────────────────────────────────────────
T+0s    Terminal 2 creates Product X
T+0.1s  CSU receives and saves to PostgreSQL
T+0.2s  WebSocket broadcast to Terminal 1
T+0.3s  Terminal 1 receives notification
T+0.4s  Terminal 1 pulls Product X from CSU
T+0.5s  Terminal 1 saves to local SQLite
T+0.6s  Terminal 1 acknowledges to CSU

Total: ~600ms for real-time sync! ⚡

┌─────────────────────────────────────────────────────────────┐
│ KEY POINTS:                                                 │
│ • WebSocket provides instant notifications                  │
│ • Updates applied within 1 second typically                 │
│ • No polling needed - push-based architecture               │
│ • Works for: Products, Customers, Inventory changes         │
└─────────────────────────────────────────────────────────────┘
```

---

## Verification Steps

### 1. Check Local SQLite Data

```bash
# Get product from local database
GET http://localhost:3001/api/products/uuid-123

Response: 200 OK
{
  "id": "uuid-123",
  "name": "New Wireless Mouse",
  "productCode": "MOUSE-001",
  "retailPrice": 29.99,
  ...
}

✅ Data available locally immediately after creation
```

### 2. Check Sync Queue Status

```bash
# Get sync statistics
GET http://localhost:3001/api/sync/stats

Response when CSU is OFFLINE:
{
  "pending": 5,        ⏳ Items waiting to sync
  "syncing": 0,
  "failed": 0,
  "synced": 0,
  "total": 5,
  "csuConnection": {
    "isConnected": false,
    "terminalId": "terminal-uuid",
    "lastSync": null,
    "pendingCount": 5,
    "status": "OFFLINE"  ❌
  }
}

Response when CSU is ONLINE (after sync):
{
  "pending": 0,
  "syncing": 0,
  "failed": 0,
  "synced": 5,         ✅ All synced!
  "total": 5,
  "csuConnection": {
    "isConnected": true,
    "terminalId": "terminal-uuid",
    "lastSync": "2025-01-15T10:35:00Z",
    "pendingCount": 0,
    "status": "ONLINE"  ✅
  }
}
```

### 3. Check Pending Items

```bash
# View items in queue
GET http://localhost:3001/api/sync/pending?limit=50

Response:
[
  {
    "id": "sync-001",
    "type": "CSU_SYNC",
    "entityType": "PRODUCT",
    "entityId": "uuid-123",
    "operation": "CREATE",
    "data": "{\"id\":\"uuid-123\",\"name\":\"New Wireless Mouse\",...}",
    "timestamp": "2025-01-15T10:30:00Z",
    "status": "PENDING",
    "retryCount": 0
  },
  ...
]
```

### 4. Check CSU Connection

```bash
# Get detailed connection status
GET http://localhost:3001/api/sync/csu/status

Response:
{
  "enabled": true,
  "http": {
    "isConnected": true,
    "terminalId": "terminal-uuid",
    "lastSync": "2025-01-15T10:35:00Z",
    "pendingCount": 0,
    "status": "ONLINE"
  },
  "websocket": {
    "isConnected": true,
    "readyState": 1,      // 1 = OPEN
    "terminalId": "terminal-uuid"
  }
}
```

### 5. Verify in CSU Database

```bash
# Check if product exists in CSU
GET http://localhost:4700/api/products/uuid-123

Response: 200 OK
{
  "id": "uuid-123",
  "name": "New Wireless Mouse",
  ...
}

✅ Product synced to central database
```

### 6. Force Sync (Manual Trigger)

```bash
# Manually trigger sync (useful for testing)
POST http://localhost:3001/api/sync/csu/sync

Response:
{
  "message": "Sync triggered successfully"
}

# Then check stats again
GET http://localhost:3001/api/sync/stats
```

---

## Examples by Entity

### Product Creation

```
POST http://localhost:3001/api/products
{
  "name": "Gaming Keyboard",
  "productCode": "KB-GAME-001",
  "retailPrice": 89.99
}

Flow:
1. Save to SQLite           → products table ✅
2. Queue for sync           → SyncQueue (PENDING) ✅
3. Background sync (30s)    → Push to CSU ✅
4. CSU saves to PostgreSQL  → central products table ✅
5. Other terminals notified → Pull and apply ✅
```

### Customer Update

```
PUT http://localhost:3001/api/customers/customer-uuid
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@example.com",
  "loyaltyPoints": 150
}

Flow:
1. Update in SQLite         → customers table ✅
2. Queue for sync           → SyncQueue (PENDING, operation: UPDATE) ✅
3. Background sync          → Push to CSU ✅
4. CSU detects conflict?    → Check version/timestamp
   - No conflict            → Apply update ✅
   - Conflict detected      → Create SyncConflict entry ⚠️
5. Broadcast to terminals   → All terminals get latest version ✅
```

### Order Creation

```
POST http://localhost:3001/api/orders
{
  "order": {
    "customerId": "customer-uuid",
    "locationId": "location-uuid",
    "totalAmount": 125.50
  },
  "lineItems": [
    { "variantId": "variant-1", "quantity": 2, "unitPrice": 50.00 },
    { "variantId": "variant-2", "quantity": 1, "unitPrice": 25.50 }
  ],
  "payments": [
    { "paymentMethodId": "cash", "amount": 125.50 }
  ]
}

Flow:
1. Transaction in SQLite:
   - Create SaleOrder       → sale_orders table ✅
   - Create OrderLineItems  → order_line_items table ✅
   - Create OrderPayments   → order_payments table ✅
2. Queue for sync           → SyncQueue (PENDING) ✅
3. Background sync          → Push to CSU with full order data ✅
4. CSU processes:
   - Save order             ✅
   - Update inventory       ✅
   - Create sales reports   ✅
5. Broadcast inventory changes → All terminals update stock ✅
```

### Product Deletion

```
DELETE http://localhost:3001/api/products/product-uuid

Flow:
1. Soft delete in SQLite    → isActive = false OR hard delete ✅
2. Queue for sync           → SyncQueue (PENDING, operation: DELETE) ✅
3. Background sync          → Push to CSU ✅
4. CSU cascades delete      → Related records handled ✅
5. Broadcast to terminals   → All terminals remove product ✅
```

---

## Summary

### Key Characteristics

✅ **Local-First Architecture**
   - All operations happen in local SQLite first
   - User gets instant response (~10-15ms)
   - No waiting for network or CSU

✅ **Automatic Background Sync**
   - Queue processor runs every 30 seconds
   - Batches up to 50 items per sync
   - Retries failed items up to 3 times

✅ **Offline Resilience**
   - Operations work without CSU connection
   - Queue persists in SQLite
   - Auto-syncs when connection restored

✅ **Real-Time Updates**
   - WebSocket for instant notifications
   - Sub-second propagation to other terminals
   - No polling overhead

✅ **Conflict Detection**
   - Version-based conflict detection
   - Multiple resolution strategies
   - Manual resolution for complex cases

✅ **Monitoring & Control**
   - Real-time sync statistics
   - Connection status monitoring
   - Manual sync triggering
   - Failed item retry

### Performance Metrics

| Operation              | Time      | Notes                       |
|------------------------|-----------|-----------------------------|
| Local save (SQLite)    | 5-10ms    | Immediate                   |
| Queue enqueue          | 2-3ms     | Immediate                   |
| Total user response    | 10-15ms   | No network wait             |
| Sync cycle interval    | 30s       | Configurable                |
| CSU push (batch 50)    | 100-500ms | Depends on data size        |
| WebSocket notification | <100ms    | Real-time                   |
| Pull and apply update  | 200-400ms | Depends on data size        |
| Total real-time sync   | 500-800ms | From Terminal 2 → Terminal 1

### Data Guarantees

✅ **Durability**: All data persists in SQLite before response
✅ **Consistency**: ACID transactions in SQLite and PostgreSQL
✅ **Availability**: Works offline, syncs when online
✅ **Partition Tolerance**: Handles network splits gracefully

---

**Last Updated**: 2025-01-15
**Version**: 1.0.0
**Status**: Production Ready 🚀

