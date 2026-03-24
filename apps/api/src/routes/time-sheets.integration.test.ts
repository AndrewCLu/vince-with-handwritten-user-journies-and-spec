import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Time Sheets API', () => {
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
        jobNumber: '1-25001',
        name: 'Test Project',
        customerId: customer.id,
      },
    });
    return { customer, project };
  }

  it('allows creator to edit a submitted time sheet', async () => {
    const creator = await createTestUserWithSession(prisma, {
      name: 'Foreman User',
      permissions: [],
    });
    const { project } = await createProjectWithCustomer();

    const createRes = await request(app)
      .post('/api/time-sheets')
      .set('Cookie', `better-auth.session_token=${creator.sessionToken}`)
      .send({
        weekStartDate: '2025-01-20',
        entries: [
          {
            projectId: project.id,
            employeeId: creator.employee.id,
            date: '2025-01-20',
            weekday: 'MONDAY',
            shift: 'FIRST',
            standardTimeHours: 8,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    const sheetId = createRes.body.data.id as string;
    const mondayEntryId = createRes.body.data.entries[0].id as string;

    const submitRes = await request(app)
      .post(`/api/time-sheets/${sheetId}/submit`)
      .set('Cookie', `better-auth.session_token=${creator.sessionToken}`);

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('SUBMITTED');

    const updateRes = await request(app)
      .put(`/api/time-sheets/${sheetId}`)
      .set('Cookie', `better-auth.session_token=${creator.sessionToken}`)
      .send({
        entries: [
          {
            id: mondayEntryId,
            projectId: project.id,
            employeeId: creator.employee.id,
            date: '2025-01-20',
            weekday: 'MONDAY',
            shift: 'FIRST',
            standardTimeHours: 7,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
          },
          {
            projectId: project.id,
            employeeId: creator.employee.id,
            date: '2025-01-21',
            weekday: 'TUESDAY',
            shift: 'FIRST',
            standardTimeHours: 4,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
          },
        ],
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.status).toBe('SUBMITTED');

    const entries = await prisma.timeEntry.findMany({
      where: { timeSheetId: sheetId },
      orderBy: { date: 'asc' },
    });

    expect(entries).toHaveLength(2);
    expect(entries[0].standardTimeHours).toBe(7);
    expect(entries[0].status).toBe('SENT_TO_SUPERVISOR');
    expect(entries[1].standardTimeHours).toBe(4);
    expect(entries[1].status).toBe('SENT_TO_SUPERVISOR');
  });

  it('still blocks unrelated users from editing submitted time sheets', async () => {
    const creator = await createTestUserWithSession(prisma, {
      name: 'Foreman User',
      permissions: [],
    });
    const unrelatedUser = await createTestUserWithSession(prisma, {
      name: 'Unrelated User',
      permissions: [],
    });
    const { project } = await createProjectWithCustomer();

    const createRes = await request(app)
      .post('/api/time-sheets')
      .set('Cookie', `better-auth.session_token=${creator.sessionToken}`)
      .send({
        weekStartDate: '2025-01-20',
        entries: [
          {
            projectId: project.id,
            employeeId: creator.employee.id,
            date: '2025-01-20',
            weekday: 'MONDAY',
            shift: 'FIRST',
            standardTimeHours: 8,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
          },
        ],
      });

    const sheetId = createRes.body.data.id as string;

    await request(app)
      .post(`/api/time-sheets/${sheetId}/submit`)
      .set('Cookie', `better-auth.session_token=${creator.sessionToken}`);

    const updateRes = await request(app)
      .put(`/api/time-sheets/${sheetId}`)
      .set('Cookie', `better-auth.session_token=${unrelatedUser.sessionToken}`)
      .send({
        entries: [
          {
            projectId: project.id,
            employeeId: creator.employee.id,
            date: '2025-01-20',
            weekday: 'MONDAY',
            shift: 'FIRST',
            standardTimeHours: 9,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
          },
        ],
      });

    expect(updateRes.status).toBe(403);
  });
});
