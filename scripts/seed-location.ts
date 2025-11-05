import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedLocation() {
  console.log('🌱 Seeding location in CSU...');

  try {
    // Check if location already exists
    let location = await prisma.location.findFirst({
      where: { code: 'LOC001' },
    });

    if (!location) {
      // Create location with the same ID as backend-proxy
      location = await prisma.location.create({
        data: {
          id: '0b4b1c16-c63d-4b7d-819c-4ec865b87c1b', // Same ID as backend-proxy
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
    } else {
      console.log('✅ Location already exists:', location.id);
    }

    console.log('\n📍 Location Data:');
    console.log('  ID:', location.id);
    console.log('  Code:', location.code);
    console.log('  Name:', location.name);
    console.log('\n✅ Location seeding completed!');

  } catch (error) {
    console.error('❌ Error seeding location:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedLocation()
  .then(() => {
    console.log('\n✅ Seeding completed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Seeding failed:', error);
    process.exit(1);
  });

