import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Projects API', () => {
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

  async function createProjectWithCustomer() {
    const customer = await prisma.customer.create({
      data: { name: 'Test Customer', address: '123 Main St', customerNumber: '100' },
    });

    const project = await prisma.project.create({
      data: {
        jobNumber: '100-26001',
        name: 'Test Project',
        customerId: customer.id,
      },
    });

    return { customer, project };
  }

  describe('GET /api/projects/:id', () => {
    it('returns project detail for users with projects:view permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:view'],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .get(`/api/projects/${project.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBe(project.id);
      expect(res.body.data.name).toBe('Test Project');
    });

    it('returns project detail for users with projects:manager permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:manager'],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .get(`/api/projects/${project.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBe(project.id);
    });

    it('returns 403 for users without project detail permissions', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .get(`/api/projects/${project.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Insufficient permissions');
    });
  });

  describe('PUT /api/projects/:id', () => {
    it('updates an active project for users with projects:manager permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:manager'],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .put(`/api/projects/${project.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'Updated Project Name',
          siteAddress: '456 Updated Ave',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Updated Project Name');
      expect(res.body.data.siteAddress).toBe('456 Updated Ave');

      const dbProject = await prisma.project.findUnique({ where: { id: project.id } });
      expect(dbProject?.name).toBe('Updated Project Name');
      expect(dbProject?.siteAddress).toBe('456 Updated Ave');
    });

    it('returns 400 when attempting to edit a completed project', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['projects:manager'],
      });
      const { project } = await createProjectWithCustomer();

      await prisma.project.update({
        where: { id: project.id },
        data: {
          jobStatus: 'COMPLETED',
          isCompleted: true,
          dateClosed: new Date(),
          dateCompleted: new Date(),
        },
      });

      const res = await request(app)
        .put(`/api/projects/${project.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'Should Not Persist',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Completed projects are read-only. Reopen the project to edit.');

      const dbProject = await prisma.project.findUnique({ where: { id: project.id } });
      expect(dbProject?.name).toBe('Test Project');
    });
  });
});
