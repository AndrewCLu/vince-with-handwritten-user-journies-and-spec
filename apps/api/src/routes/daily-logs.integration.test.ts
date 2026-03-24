import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import app from '../app.js';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';

describe('Daily Logs API', () => {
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
        jobNumber: '1-26001',
        name: 'Test Project',
        customerId: customer.id,
      },
    });

    return { customer, project };
  }

  it('creates a daily log with subcontractor crew size', async () => {
    const { employee, sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['projects:view'],
    });
    const { project } = await createProjectWithCustomer();

    const res = await request(app)
      .post('/api/daily-logs')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        date: '2026-03-02',
        weekday: 'MONDAY',
        weather: 'Sunny',
        notes: 'Installed fixtures and completed trim-out.',
        subcontractors: [{ name: 'Acme Subs', crewSize: 5 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.projectId).toBe(project.id);
    expect(res.body.data.employeeId).toBe(employee.id);
    expect(res.body.data.subcontractors).toHaveLength(1);
    expect(res.body.data.subcontractors[0]).toMatchObject({
      name: 'Acme Subs',
      crewSize: 5,
      hours: null,
    });

    const storedSub = await prisma.subcontractorLogEntry.findFirst({
      where: { dailyLogEntryId: res.body.data.id },
    });
    expect(storedSub?.crewSize).toBe(5);
    expect(storedSub?.hours).toBeNull();
  });

  it('keeps legacy subcontractor hours support for existing clients', async () => {
    const { sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['projects:view'],
    });
    const { project } = await createProjectWithCustomer();

    const res = await request(app)
      .post('/api/daily-logs')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        date: '2026-03-03',
        weekday: 'TUESDAY',
        subcontractors: [{ name: 'Legacy Sub', hours: 7.5 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.subcontractors).toHaveLength(1);
    expect(res.body.data.subcontractors[0]).toMatchObject({
      name: 'Legacy Sub',
      crewSize: null,
      hours: 7.5,
    });
  });

  it('allows repeated edits to a daily log without lockout', async () => {
    const { sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['projects:view'],
    });
    const { project } = await createProjectWithCustomer();

    const createRes = await request(app)
      .post('/api/daily-logs')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        date: '2026-03-04',
        weekday: 'WEDNESDAY',
        notes: 'Initial work description',
      });

    expect(createRes.status).toBe(201);
    const logId = createRes.body.data.id as string;

    const firstUpdateRes = await request(app)
      .put(`/api/daily-logs/${logId}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        notes: 'Updated work description once',
      });

    expect(firstUpdateRes.status).toBe(200);
    expect(firstUpdateRes.body.data.notes).toBe('Updated work description once');

    const secondUpdateRes = await request(app)
      .put(`/api/daily-logs/${logId}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        notes: 'Updated work description twice',
      });

    expect(secondUpdateRes.status).toBe(200);
    expect(secondUpdateRes.body.data.notes).toBe('Updated work description twice');

    const getRes = await request(app)
      .get(`/api/daily-logs/${logId}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.notes).toBe('Updated work description twice');
  });
});
