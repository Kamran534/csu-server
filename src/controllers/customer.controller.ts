import { Request, Response } from 'express';
import { prisma } from '../server';

/**
 * List all customers (aggregated from all terminals)
 */
export async function listCustomers(req: Request, res: Response) {
  try {
    const { take = '20', skip = '0', search } = req.query;

    const where: any = { isActive: true };

    if (search) {
      where.OR = [
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
        { phone: { contains: search as string, mode: 'insensitive' } },
        { code: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        take: parseInt(take as string),
        skip: parseInt(skip as string),
        include: {
          group: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.customer.count({ where }),
    ]);

    res.json({
      value: customers,
      count: customers.length,
      total,
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Get customer details
 */
export async function getCustomer(req: Request, res: Response) {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: req.params.id },
      include: {
        group: true,
        addresses: true,
        saleOrders: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    res.json(customer);
  } catch (error: any) {
    throw error;
  }
}
