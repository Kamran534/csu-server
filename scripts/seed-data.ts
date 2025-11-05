import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seed() {
  console.log('🌱 Seeding database...');

  try {
    // Seed Categories
    const category1 = await prisma.category.upsert({
      where: { code: 'cat-smartphones' },
      update: {},
      create: {
        code: 'cat-smartphones',
        name: 'Smartphones',
        description: 'Mobile phones and smartphones',
        isActive: true,
      },
    });

    const category2 = await prisma.category.upsert({
      where: { code: 'cat-tablets' },
      update: {},
      create: {
        code: 'cat-tablets',
        name: 'Tablets',
        description: 'Tablet devices',
        isActive: true,
      },
    });

    const category3 = await prisma.category.upsert({
      where: { code: 'cat-accessories' },
      update: {},
      create: {
        code: 'cat-accessories',
        name: 'Accessories',
        description: 'Phone accessories',
        isActive: true,
      },
    });

    console.log('✅ Categories seeded');

    // Seed Brands
    const brand1 = await prisma.brand.upsert({
      where: { code: 'brand-samsung' },
      update: {},
      create: {
        code: 'brand-samsung',
        name: 'Samsung',
        description: 'Samsung products',
        isActive: true,
      },
    });

    const brand2 = await prisma.brand.upsert({
      where: { code: 'brand-apple' },
      update: {},
      create: {
        code: 'brand-apple',
        name: 'Apple',
        description: 'Apple products',
        isActive: true,
      },
    });

    console.log('✅ Brands seeded');

    // Seed Tax Categories
    const taxCategory1 = await prisma.taxCategory.upsert({
      where: { code: 'tax-standard' },
      update: {},
      create: {
        code: 'tax-standard',
        name: 'Standard Tax',
        description: 'Standard tax rate applied',
        isActive: true,
      },
    });

    const taxCategory2 = await prisma.taxCategory.upsert({
      where: { code: 'tax-exempt' },
      update: {},
      create: {
        code: 'tax-exempt',
        name: 'Tax Exempt',
        description: 'Items exempt from tax',
        isActive: true,
      },
    });

    console.log('✅ Tax Categories seeded');

    // Seed Tax Rates
    const taxRate = await prisma.taxRate.create({
      data: {
        taxCategoryId: taxCategory1.id,
        name: 'Standard VAT',
        rate: 10.0,
        country: 'US',
        isActive: true,
      },
    });

    console.log('✅ Tax Rates seeded');

    console.log('\n🎉 Database seeded successfully!');
    console.log('\nSummary:');
    console.log(`- Categories: 3`);
    console.log(`- Brands: 2`);
    console.log(`- Tax Categories: 2`);
    console.log(`- Tax Rates: 1`);

  } catch (error) {
    console.error('❌ Error seeding database:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seed()
  .then(() => {
    console.log('✅ Seeding complete');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  });

