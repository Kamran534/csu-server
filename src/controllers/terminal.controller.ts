import { Request, Response } from 'express';
import { prisma } from '../server';
import { generateApiKey } from '../services/auth.service';

/**
 * List all terminals
 */
export async function listTerminals(req: Request, res: Response) {
  try {
    const { status, locationId } = req.query;

    const terminals = await prisma.terminal.findMany({
      where: {
        ...(status && { status: status as any }),
        ...(locationId && { locationId: locationId as string }),
      },
      include: {
        location: true,
      },
      orderBy: { registeredAt: 'desc' },
    });

    res.json({
      value: terminals,
      count: terminals.length,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get terminal by ID
 */
export async function getTerminal(req: Request, res: Response) {
  try {
    const terminal = await prisma.terminal.findUnique({
      where: { id: req.params.id },
      include: {
        location: true,
        syncLogs: {
          take: 10,
          orderBy: { startedAt: 'desc' },
        },
        conflicts: {
          where: { resolution: 'PENDING' },
        },
      },
    });

    if (!terminal) {
      return res.status(404).json({ error: 'Terminal not found' });
    }

    res.json(terminal);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Register new terminal
 */
export async function registerTerminal(req: Request, res: Response) {
  try {
    const {
      terminalCode,
      terminalName,
      locationId,
      macAddress,
      registeredBy,
    } = req.body;

    // Check if terminal code already exists
    const existing = await prisma.terminal.findUnique({
      where: { terminalCode },
    });

    if (existing) {
      return res.status(409).json({
        error: 'Terminal code already exists',
        code: 'DUPLICATE_TERMINAL_CODE',
      });
    }

    // Generate API key
    const apiKey = generateApiKey();

    // Create terminal
    const terminal = await prisma.terminal.create({
      data: {
        terminalCode,
        terminalName,
        apiKey,
        locationId,
        macAddress,
        registeredBy,
        status: 'OFFLINE',
      },
      include: {
        location: true,
      },
    });

    res.status(201).json({
      ...terminal,
      message: 'Terminal registered successfully. Please save the API key securely.',
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Update terminal
 */
export async function updateTerminal(req: Request, res: Response) {
  try {
    const { terminalName, locationId, isActive } = req.body;

    const terminal = await prisma.terminal.update({
      where: { id: req.params.id },
      data: {
        ...(terminalName && { terminalName }),
        ...(locationId && { locationId }),
        ...(typeof isActive === 'boolean' && { isActive }),
      },
      include: {
        location: true,
      },
    });

    res.json(terminal);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Regenerate terminal API key
 */
export async function regenerateApiKey(req: Request, res: Response) {
  try {
    const apiKey = generateApiKey();

    const terminal = await prisma.terminal.update({
      where: { id: req.params.id },
      data: { apiKey },
    });

    res.json({
      terminalId: terminal.id,
      apiKey,
      message: 'API key regenerated successfully. Update the terminal configuration.',
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Terminal heartbeat
 */
export async function heartbeat(req: Request, res: Response) {
  try {
    const { version } = req.body;

    const terminal = await prisma.terminal.update({
      where: { id: req.params.id },
      data: {
        lastHeartbeat: new Date(),
        status: 'ONLINE',
        ...(version && { version }),
      },
    });

    res.json({
      status: 'ok',
      serverTime: new Date().toISOString(),
      terminal: {
        id: terminal.id,
        code: terminal.terminalCode,
      },
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Delete terminal
 */
export async function deleteTerminal(req: Request, res: Response) {
  try {
    await prisma.terminal.delete({
      where: { id: req.params.id },
    });

    res.json({
      message: 'Terminal deleted successfully',
    });
  } catch (error: any) {
    throw error;
  }
}
