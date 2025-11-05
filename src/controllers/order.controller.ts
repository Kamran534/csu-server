import { Request, Response } from 'express';
import { prisma } from '../server';

/**
 * List all orders (aggregated from all terminals)
 */
export async function listOrders(req: Request, res: Response) {
  try {
    const {
      take = '20',
      skip = '0',
      status,
      locationId,
      startDate,
      endDate,
    } = req.query;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (locationId) {
      where.locationId = locationId;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate as string);
      if (endDate) where.createdAt.lte = new Date(endDate as string);
    }

    const [orders, total] = await Promise.all([
      prisma.saleOrder.findMany({
        where,
        take: parseInt(take as string),
        skip: parseInt(skip as string),
        include: {
          customer: {
            select: {
              firstName: true,
              lastName: true,
              code: true,
            },
          },
          location: {
            select: {
              name: true,
              code: true,
            },
          },
          _count: {
            select: {
              lines: true,
              payments: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.saleOrder.count({ where }),
    ]);

    res.json({
      value: orders,
      count: orders.length,
      total,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get order details
 */
export async function getOrder(req: Request, res: Response) {
  try {
    const order = await prisma.saleOrder.findUnique({
      where: { id: req.params.id },
      include: {
        customer: true,
        location: true,
        shift: true,
        lines: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        payments: true,
        discounts: true,
      },
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Find order by order number
 */
export async function getOrderByNumber(req: Request, res: Response) {
  try {
    const order = await prisma.saleOrder.findUnique({
      where: { orderNumber: req.params.orderNumber },
      include: {
        customer: true,
        location: true,
        lines: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        payments: true,
        discounts: true,
      },
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error: any) {
    throw error;
  }
}

/**
 * List serial numbers linked to an order
 */
export async function getOrderSerials(req: Request, res: Response) {
  try {
    const serials = await prisma.serialNumber.findMany({
      where: { orderId: req.params.id },
      include: { variant: { include: { product: true } }, location: true, orderLine: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(serials);
  } catch (error: any) {
    throw error;
  }
}