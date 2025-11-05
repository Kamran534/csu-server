import { Request, Response, NextFunction } from 'express';
import { prisma } from '../server';

/**
 * Middleware to verify terminal API key
 */
export async function verifyTerminalAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key is required',
      });
    }

    // Verify API key exists and belongs to active terminal
    const terminal = await prisma.terminal.findFirst({
      where: {
        apiKey,
        isActive: true,
      },
    });

    if (!terminal) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid API key',
      });
    }

    // Attach terminal to request object
    (req as any).terminal = terminal;

    next();
  } catch (error) {
    console.error('[Auth Middleware] Error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Authentication failed',
    });
  }
}

/**
 * Optional auth - doesn't block if no API key
 */
export async function optionalTerminalAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const apiKey = req.headers['x-api-key'] as string;

    if (apiKey) {
      const terminal = await prisma.terminal.findFirst({
        where: {
          apiKey,
          isActive: true,
        },
      });

      if (terminal) {
        (req as any).terminal = terminal;
      }
    }

    next();
  } catch (error) {
    console.error('[Optional Auth Middleware] Error:', error);
    next();
  }
}
