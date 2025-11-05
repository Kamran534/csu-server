import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';

/**
 * Validation middleware factory
 */
export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = schema.safeParse(req.body);

      if (!result.success) {
        return res.status(400).json({
          error: 'Validation failed',
          details: result.error.errors.map(err => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        });
      }

      // Replace body with validated data
      req.body = result.data;
      next();
    } catch (error) {
      console.error('[Validation Middleware] Error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'Validation failed',
      });
    }
  };
}

/**
 * Validate query parameters
 */
export function validateQuery(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = schema.safeParse(req.query);

      if (!result.success) {
        return res.status(400).json({
          error: 'Invalid query parameters',
          details: result.error.errors.map(err => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        });
      }

      req.query = result.data as any;
      next();
    } catch (error) {
      console.error('[Query Validation Middleware] Error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'Query validation failed',
      });
    }
  };
}

/**
 * Validate URL parameters
 */
export function validateParams(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = schema.safeParse(req.params);

      if (!result.success) {
        return res.status(400).json({
          error: 'Invalid URL parameters',
          details: result.error.errors.map(err => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        });
      }

      req.params = result.data as any;
      next();
    } catch (error) {
      console.error('[Params Validation Middleware] Error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'Parameter validation failed',
      });
    }
  };
}
