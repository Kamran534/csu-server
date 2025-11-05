import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedTestData() {
  console.log('🌱 Seeding test data in CSU...');

  try {
    // Create Location (if doesn't exist)
    let location = await prisma.location.findFirst({
      where: { code: 'LOC001' },
    });

    if (!location) {
      location = await prisma.location.create({
        data: {
          id: '0b4b1c16-c63d-4b7d-819c-4ec865b87c1b',
          code: 'LOC001',
          name: 'Main Store',
          type: 'STORE',
          address: '123 Main Street',
          city: 'New York',
          state: 'NY',
          zipCode: '10001',
          country: 'USA',
          phone: '555-0100',
          email: 'store@example.com',
          timezone: 'America/New_York',
          taxRate: 0.08,
          isActive: true,
        },
      });
      console.log('✅ Created location:', location.id);
    }

    // Create Product (if doesn't exist)
    let product = await prisma.product.findFirst({
      where: { code: 'TEST-PRODUCT-001' },
    });

    if (!product) {
      product = await prisma.product.create({
        data: {
          id: '11b6c6ae-67ec-4879-bf69-e745ab490938',
          code: 'TEST-PRODUCT-001',
          name: 'Test Product',
          description: 'A test product for API testing',
          isActive: true,
        },
      });
      console.log('✅ Created product:', product.id);
    }

    // Create Product Variant (if doesn't exist)
    let variant = await prisma.productVariant.findFirst({
      where: { sku: 'TEST-VARIANT-001' },
    });

    if (!variant) {
      variant = await prisma.productVariant.create({
        data: {
          id: '4576e39a-6226-4272-a5da-8f621a8f6dea',
          productId: product.id,
          sku: 'TEST-VARIANT-001',
          name: 'Default Variant',
          price: 99.99, // CSU uses 'price' not 'retailPrice'
          cost: 50.00,
          isActive: true,
        },
      });
      console.log('✅ Created variant:', variant.id);
    }

    console.log('\n📦 Test Data in CSU:');
    console.log('📍 Location ID:', location.id);
    console.log('📦 Product ID:', product.id);
    console.log('📦 Variant ID:', variant.id);
    console.log('💳 Payment Methods: Use "CASH" or "CARD" as method strings (no separate PaymentMethod model in CSU)');
    console.log('\n✅ Seeding completed!');

  } catch (error) {
    console.error('❌ Error seeding data:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedTestData()
  .then(() => {
    console.log('\n✅ All test data created in CSU!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Seeding failed:', error);
    process.exit(1);
  });

