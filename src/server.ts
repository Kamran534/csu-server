import 'express-async-errors';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { WebSocketServer } from 'ws';
import http from 'http';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

// Load environment variables
config();

// Initialize Prisma Client
export const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 4700;
const WS_PORT = process.env.WS_PORT || 4701;

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, Postman, curl)
    if (!origin) return callback(null, true);

    // List of allowed origins
    const allowedOrigins = [
      'http://localhost:4200',
      'http://localhost:4700',
      ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : [])
    ];

    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(null, true); // Allow all origins for now
    }
  },
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Swagger documentation configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Local CSU Server API',
      version: '1.0.0',
      description: `
# Local Central Service Unit (CSU) API

The Local CSU Server acts as a central hub for synchronizing data between multiple POS terminals in a branch.

## Features
- **Bidirectional Sync**: Terminal ↔ CSU ↔ Cloud
- **Real-time Updates**: WebSocket connections for instant sync
- **Conflict Resolution**: Automatic conflict detection and resolution
- **Terminal Management**: Register and monitor terminals
- **Dashboard**: Analytics and monitoring endpoints

## Authentication
Terminals must authenticate using API keys:
- Include \`x-api-key\` header in requests
- Get API key when registering a terminal

## Sync Flow
1. **Terminal → CSU**: Terminal pushes changes via \`POST /api/sync/push\`
2. **CSU Processing**: CSU validates and stores data
3. **CSU → Terminals**: CSU broadcasts updates to other terminals
4. **Terminal Pull**: Terminals can also poll using \`GET /api/sync/pull/:terminalId\`
      `,
      contact: {
        name: 'API Support',
      },
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
        description: 'Local CSU Server',
      },
      {
        url: 'http://192.168.1.100:4700',
        description: 'Branch CSU Server (example)',
      },
    ],
    tags: [
      {
        name: 'Health',
        description: 'Health check and status endpoints',
      },
      {
        name: 'Terminals',
        description: 'Terminal registration and management',
      },
      {
        name: 'Synchronization',
        description: 'Data synchronization endpoints for terminals',
      },
      {
        name: 'Dashboard',
        description: 'Monitoring and analytics',
      },
      {
        name: 'Customers',
        description: 'Customer data access',
      },
      {
        name: 'Products',
        description: 'Product data access',
      },
      {
        name: 'Orders',
        description: 'Order data access',
      },
      {
        name: 'Inventory',
        description: 'Aggregated inventory adjustments and transfers',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Terminal API key for authentication',
        },
      },
      schemas: {
        Terminal: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            terminalCode: { type: 'string' },
            terminalName: { type: 'string' },
            apiKey: { type: 'string' },
            status: { type: 'string', enum: ['ONLINE', 'OFFLINE', 'SYNCING', 'ERROR'] },
            locationId: { type: 'string', format: 'uuid' },
            lastHeartbeat: { type: 'string', format: 'date-time' },
            lastSyncAt: { type: 'string', format: 'date-time' },
            isActive: { type: 'boolean' },
            registeredAt: { type: 'string', format: 'date-time' },
          },
        },
        SyncLog: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            terminalId: { type: 'string', format: 'uuid' },
            direction: { type: 'string', enum: ['TERMINAL_TO_CSU', 'CSU_TO_TERMINAL', 'CSU_TO_CLOUD', 'CLOUD_TO_CSU'] },
            entityType: { type: 'string' },
            entityId: { type: 'string', format: 'uuid' },
            operation: { type: 'string', enum: ['CREATE', 'UPDATE', 'DELETE'] },
            data: { type: 'string' },
            status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CONFLICT'] },
            startedAt: { type: 'string', format: 'date-time' },
            completedAt: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            message: { type: 'string' },
            code: { type: 'string' },
            details: { type: 'array' },
          },
        },
      },
      responses: {
        NotFound: {
          description: 'Resource not found',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        BadRequest: {
          description: 'Bad request',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        Unauthorized: {
          description: 'Missing or invalid API key',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        InternalServerError: {
          description: 'Internal server error',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
      },
    },
    security: [
      {
        ApiKeyAuth: [],
      },
    ],
  },
  apis: ['./src/routes/*.ts'], // Path to route files for swagger comments
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Local CSU Server API Documentation',
}));

// Import routes
import healthRoutes from './routes/health.routes';
import terminalRoutes from './routes/terminal.routes';
import syncRoutes from './routes/sync.routes';
import dashboardRoutes from './routes/dashboard.routes';
import customerRoutes from './routes/customer.routes';
import productRoutes from './routes/product.routes';
import orderRoutes from './routes/order.routes';
import inventoryRoutes from './routes/inventory.routes';

// Import error middleware
import { errorHandler, notFoundHandler } from './middleware/error.middleware';

// Register routes
app.use('/api/health', healthRoutes);
app.use('/api/terminals', terminalRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/inventory', inventoryRoutes);

// Root endpoint
app.get('/', (req: Request, res: Response) => {
  res.json({
    message: 'Local CSU Server is running',
    version: '1.0.0',
    branch: process.env.BRANCH_CODE,
    endpoints: {
      health: '/api/health',
      terminals: '/api/terminals',
      sync: '/api/sync',
      dashboard: '/api/dashboard',
      customers: '/api/customers',
      products: '/api/products',
      orders: '/api/orders',
      docs: '/api-docs',
    },
  });
});

// 404 handler (must be before error handler)
app.use(notFoundHandler);

// Error handling middleware (must be last)
app.use(errorHandler);

// Create HTTP server for WebSocket
const server = http.createServer(app);

// WebSocket server for real-time terminal connections
const wss = new WebSocketServer({ port: Number(WS_PORT) });

// Store active terminal connections
const terminalConnections = new Map<string, any>();

wss.on('connection', (ws, req) => {
  console.log('[WebSocket] New connection from', req.socket.remoteAddress);

  let terminalId: string | null = null;

  ws.on('message', async (message: string) => {
    try {
      const data = JSON.parse(message.toString());

      switch (data.type) {
        case 'AUTH':
          // Authenticate terminal
          const terminal = await prisma.terminal.findFirst({
            where: { apiKey: data.apiKey },
          });

          if (terminal) {
            terminalId = terminal.id;
            terminalConnections.set(terminalId, ws);

            // Update terminal status
            await prisma.terminal.update({
              where: { id: terminalId },
              data: {
                status: 'ONLINE',
                lastHeartbeat: new Date(),
                ipAddress: req.socket.remoteAddress,
              },
            });

            ws.send(JSON.stringify({
              type: 'AUTH_SUCCESS',
              terminalId,
              message: 'Terminal authenticated successfully',
            }));

            console.log(`[WebSocket] Terminal ${terminal.terminalCode} authenticated`);
          } else {
            ws.send(JSON.stringify({
              type: 'AUTH_FAILED',
              message: 'Invalid API key',
            }));
            ws.close();
          }
          break;

        case 'HEARTBEAT':
          if (terminalId) {
            await prisma.terminal.update({
              where: { id: terminalId },
              data: { lastHeartbeat: new Date() },
            });

            ws.send(JSON.stringify({ type: 'HEARTBEAT_ACK' }));
          }
          break;

        case 'SYNC_DATA':
          if (terminalId) {
            // Handle incoming sync data from terminal
            console.log(`[WebSocket] Received sync data from terminal ${terminalId}`);
            // Process sync data (will be implemented in sync service)
            ws.send(JSON.stringify({
              type: 'SYNC_ACK',
              message: 'Data received',
            }));
          }
          break;

        default:
          console.log('[WebSocket] Unknown message type:', data.type);
      }
    } catch (error) {
      console.error('[WebSocket] Error processing message:', error);
    }
  });

  ws.on('close', async () => {
    if (terminalId) {
      terminalConnections.delete(terminalId);

      await prisma.terminal.update({
        where: { id: terminalId },
        data: { status: 'OFFLINE' },
      }).catch(err => console.error('Error updating terminal status:', err));

      console.log(`[WebSocket] Terminal ${terminalId} disconnected`);
    }
  });

  ws.on('error', (error) => {
    console.error('[WebSocket] Connection error:', error);
  });
});

// Broadcast function to send updates to specific terminal
export function broadcastToTerminal(terminalId: string, data: any) {
  const ws = terminalConnections.get(terminalId);
  if (ws && ws.readyState === 1) { // OPEN
    ws.send(JSON.stringify(data));
    return true;
  }
  return false;
}

// Broadcast function to all terminals
export function broadcastToAllTerminals(data: any) {
  console.log('[CSU] Broadcasting:', {
    type: data.type,
    entityType: data.entityType,
    entityId: data.entityId,
    terminals: terminalConnections.size
  });
  
  let successCount = 0;
  terminalConnections.forEach((ws, terminalId) => {
    if (ws.readyState === 1) {
      try {
        ws.send(JSON.stringify(data));
        console.log(`[CSU] ✅ Broadcast sent to terminal: ${terminalId}`);
        successCount++;
      } catch (error) {
        console.error(`[CSU] ❌ Failed to send to terminal ${terminalId}:`, error);
      }
    }
  });
  
  console.log(`[CSU] Broadcasting to ${successCount} terminals`);
  return successCount;
}

// Start servers
async function startServer() {
  try {
    // Test database connection
    await prisma.$connect();
    console.log('[Database] Connected to PostgreSQL');

    // Start HTTP server
    server.listen(PORT, () => {
      console.log(`[HTTP] Local CSU Server running on port ${PORT}`);
      console.log(`[HTTP] API Documentation: http://localhost:${PORT}/api-docs`);
    });

    // WebSocket server already started
    console.log(`[WebSocket] Server running on port ${WS_PORT}`);

    // Initialize branch if not exists
    const branchCode = process.env.BRANCH_CODE || 'BRANCH001';
    const existingBranch = await prisma.branch.findUnique({
      where: { branchCode },
    });

    if (!existingBranch) {
      await prisma.branch.create({
        data: {
          branchCode,
          branchName: process.env.BRANCH_NAME || 'Main Branch',
          cloudSyncEnabled: process.env.CLOUD_SYNC_ENABLED === 'true',
        },
      });
      console.log(`[Database] Branch ${branchCode} initialized`);
    }

  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  console.log('[Server] Shutting down gracefully...');

  // Close WebSocket connections
  wss.clients.forEach((ws) => {
    ws.close();
  });
  wss.close();

  // Close HTTP server
  server.close();

  // Disconnect Prisma
  await prisma.$disconnect();

  console.log('[Server] Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start the server
startServer();

export { terminalConnections };
