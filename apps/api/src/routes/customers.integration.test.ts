import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Customers API', () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = await setupTestDatabase();
  }, 120_000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  describe('GET /api/customers', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/customers');
      expect(res.status).toBe(401);
    });

    it('returns customer list for user with projects:view', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:view'],
      });

      await prisma.customer.create({
        data: { name: 'Test Customer', address: '123 Main St', customerNumber: '100' },
      });

      const res = await request(app)
        .get('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].name).toBe('Test Customer');
    });

    it('returns customer list for user with only customers:create (Journey 22)', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['customers:create'],
      });

      await prisma.customer.create({
        data: { name: 'PM Customer', address: '456 Oak Ave', customerNumber: '200' },
      });

      const res = await request(app)
        .get('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].name).toBe('PM Customer');
    });

    it('returns 403 for user without projects:view or customers:create', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:create_field'],
      });

      const res = await request(app)
        .get('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/customers', () => {
    it('creates a customer for authorized users', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['customers:create'],
      });

      const res = await request(app)
        .post('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'New Customer LLC',
          customerNumber: '100',
          address: '100 Main St',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('New Customer LLC');
    });

    it('returns 409 when company name already exists (case-insensitive)', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['customers:create'],
      });

      await prisma.customer.create({
        data: {
          name: 'Duplicate Name Co',
          customerNumber: '101',
          address: '101 Main St',
        },
      });

      const res = await request(app)
        .post('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'duplicate name co',
          customerNumber: '102',
          address: '102 Main St',
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe('A customer with this company name already exists');
    });

    it('returns 400 for missing required fields', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['customers:create'],
      });

      const res = await request(app)
        .post('/api/customers')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({});

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/customers/:id', () => {
    it('returns customer detail for user with projects:view', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:view'],
      });

      const customer = await prisma.customer.create({
        data: {
          name: 'Detail Customer',
          address: '789 Elm Dr',
          customerNumber: '101',
          representatives: {
            create: [{ name: 'Rep One', email: 'rep@test.com', phoneNumber: '555-0000' }],
          },
        },
      });

      const res = await request(app)
        .get(`/api/customers/${customer.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Detail Customer');
      expect(res.body.data.representatives).toBeDefined();
      expect(res.body.data.representatives.length).toBe(1);
    });

    it('returns customer detail for user with only customers:create (Journey 22)', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['customers:create'],
      });

      const customer = await prisma.customer.create({
        data: {
          name: 'PM Detail Customer',
          address: '999 Pine Rd',
          customerNumber: '301',
        },
      });

      const res = await request(app)
        .get(`/api/customers/${customer.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('PM Detail Customer');
    });

    it('returns 404 for non-existent customer', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:view'],
      });

      const res = await request(app)
        .get('/api/customers/99999')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(404);
    });
  });
});
