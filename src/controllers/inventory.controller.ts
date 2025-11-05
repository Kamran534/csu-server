import { Request, Response } from 'express';
import { prisma } from '../server';

export async function listAdjustments(req: Request, res: Response) {
  const take = parseInt((req.query.take as string) || '20');
  const skip = parseInt((req.query.skip as string) || '0');
  const locationId = req.query.locationId as string | undefined;
  const where: any = locationId ? { locationId } : {};
  const [items, total] = await Promise.all([
    prisma.stockAdjustment.findMany({
      where,
      include: { lineItems: true, location: true },
      orderBy: { adjustedAt: 'desc' },
      take,
      skip,
    }),
    prisma.stockAdjustment.count({ where }),
  ]);
  res.json({ value: items, count: items.length, total });
}

export async function listTransfers(req: Request, res: Response) {
  const take = parseInt((req.query.take as string) || '20');
  const skip = parseInt((req.query.skip as string) || '0');
  const status = req.query.status as string | undefined;
  const where: any = status ? { status } : {};
  const [items, total] = await Promise.all([
    prisma.stockTransfer.findMany({
      where,
      include: { lineItems: true, fromLocation: true, toLocation: true },
      orderBy: { transferDate: 'desc' },
      take,
      skip,
    }),
    prisma.stockTransfer.count({ where }),
  ]);
  res.json({ value: items, count: items.length, total });
}


