import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Time Entries API', () => {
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

  describe('POST /api/time', () => {
    it('creates a time entry', async () => {
      const { employee, sessionToken } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .post('/api/time')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          employeeId: employee.id,
          projectId: project.id,
          date: '2025-01-20',
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
        });

      expect(res.status).toBe(201);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.standardTimeHours).toBe(8);
      expect(res.body.data.status).toBe('PENDING');
    });

    it('rejects time entries with invalid dates', async () => {
      const { employee, sessionToken } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .post('/api/time')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          employeeId: employee.id,
          projectId: project.id,
          date: '99/99/9999',
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation error');
    });

    it('rejects time entries with unrealistic hour values', async () => {
      const { employee, sessionToken } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const res = await request(app)
        .post('/api/time')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          employeeId: employee.id,
          projectId: project.id,
          date: '2025-01-20',
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 99999,
          overtimeHours: 0,
          doubleTimeHours: 0,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation error');
    });
  });

  describe('GET /api/time', () => {
    it('returns own time entries', async () => {
      const { employee, sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      await prisma.timeEntry.create({
        data: {
          employeeId: employee.id,
          projectId: project.id,
          date: new Date('2025-01-20'),
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'PENDING',
          createdByUserId: userId,
        },
      });

      const res = await request(app)
        .get('/api/time')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });
  });

  describe('Time entry approval workflow', () => {
    it('follows the full approval workflow: PENDING -> SENT_TO_SUPERVISOR -> APPROVED_BY_SUPERVISOR -> APPROVED_BY_PAYROLL', async () => {
      // Create supervisor
      const supervisor = await createTestUserWithSession(prisma, {
        name: 'Supervisor',
        permissions: ['employees:view_field'],
      });

      // Create worker under supervisor
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
        supervisorId: supervisor.employee.id,
      });

      // Create payroll user
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll Admin',
        permissions: ['payroll'],
      });

      const { project } = await createProjectWithCustomer();

      // Worker creates time entry
      const createRes = await request(app)
        .post('/api/time')
        .set('Cookie', `better-auth.session_token=${worker.sessionToken}`)
        .send({
          employeeId: worker.employee.id,
          projectId: project.id,
          date: '2025-01-20',
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 2,
          doubleTimeHours: 0,
        });

      expect(createRes.status).toBe(201);
      const entryId = createRes.body.data.id;

      // Worker submits for approval (PENDING -> SENT_TO_SUPERVISOR)
      const submitRes = await request(app)
        .post(`/api/time/${entryId}/ready-for-approval`)
        .set('Cookie', `better-auth.session_token=${worker.sessionToken}`);

      expect(submitRes.status).toBe(200);
      expect(submitRes.body.data.status).toBe('SENT_TO_SUPERVISOR');

      // Supervisor approves (SENT_TO_SUPERVISOR -> APPROVED_BY_SUPERVISOR)
      const supervisorApproveRes = await request(app)
        .post(`/api/time/${entryId}/approve`)
        .set('Cookie', `better-auth.session_token=${supervisor.sessionToken}`);

      expect(supervisorApproveRes.status).toBe(200);
      expect(supervisorApproveRes.body.data.status).toBe('APPROVED_BY_SUPERVISOR');

      // Payroll approves (APPROVED_BY_SUPERVISOR -> APPROVED_BY_PAYROLL)
      const payrollApproveRes = await request(app)
        .post(`/api/time/${entryId}/approve`)
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`);

      expect(payrollApproveRes.status).toBe(200);
      expect(payrollApproveRes.body.data.status).toBe('APPROVED_BY_PAYROLL');
    });
  });

  describe('POST /api/time/bulk-approve', () => {
    it('bulk approves entries in various statuses', async () => {
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
      });
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      // Create entries in different statuses
      const entry1 = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-20'),
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'APPROVED_BY_SUPERVISOR',
          createdByUserId: worker.userId,
        },
      });
      const entry2 = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-21'),
          weekday: 'TUESDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'SENT_TO_PAYROLL',
          createdByUserId: worker.userId,
        },
      });

      const res = await request(app)
        .post('/api/time/bulk-approve')
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`)
        .send({ timeEntryIds: [entry1.id, entry2.id] });

      expect(res.status).toBe(200);
      expect(res.body.data.succeeded).toContain(entry1.id);
      expect(res.body.data.succeeded).toContain(entry2.id);
      expect(res.body.data.failed).toHaveLength(0);

      // Verify DB status
      const updated1 = await prisma.timeEntry.findUnique({ where: { id: entry1.id } });
      const updated2 = await prisma.timeEntry.findUnique({ where: { id: entry2.id } });
      expect(updated1?.status).toBe('APPROVED_BY_PAYROLL');
      expect(updated2?.status).toBe('APPROVED_BY_PAYROLL');
    });

    it('already-approved entries succeed without error (idempotent)', async () => {
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
      });
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const entry = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-20'),
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'APPROVED_BY_PAYROLL',
          createdByUserId: worker.userId,
        },
      });

      const res = await request(app)
        .post('/api/time/bulk-approve')
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`)
        .send({ timeEntryIds: [entry.id] });

      expect(res.status).toBe(200);
      expect(res.body.data.succeeded).toContain(entry.id);
      expect(res.body.data.failed).toHaveLength(0);
    });

    it('non-payroll user gets 403', async () => {
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });

      const res = await request(app)
        .post('/api/time/bulk-approve')
        .set('Cookie', `better-auth.session_token=${worker.sessionToken}`)
        .send({ timeEntryIds: ['00000000-0000-0000-0000-000000000001'] });

      expect(res.status).toBe(403);
    });

    it('reports invalid IDs in failed array', async () => {
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
      });

      const fakeId = '00000000-0000-0000-0000-000000000099';
      const res = await request(app)
        .post('/api/time/bulk-approve')
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`)
        .send({ timeEntryIds: [fakeId] });

      expect(res.status).toBe(200);
      expect(res.body.data.succeeded).toHaveLength(0);
      expect(res.body.data.failed).toHaveLength(1);
      expect(res.body.data.failed[0].id).toBe(fakeId);
    });
  });

  describe('POST /api/time/bulk-reopen', () => {
    it('reverts entries to correct statuses', async () => {
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
      });
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const approvedByPayroll = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-20'),
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'APPROVED_BY_PAYROLL',
          createdByUserId: worker.userId,
        },
      });

      const sentToPayroll = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-21'),
          weekday: 'TUESDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'SENT_TO_PAYROLL',
          createdByUserId: worker.userId,
        },
      });

      const approvedBySupervisor = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-22'),
          weekday: 'WEDNESDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'APPROVED_BY_SUPERVISOR',
          createdByUserId: worker.userId,
        },
      });

      const res = await request(app)
        .post('/api/time/bulk-reopen')
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`)
        .send({
          timeEntryIds: [approvedByPayroll.id, sentToPayroll.id, approvedBySupervisor.id],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.succeeded).toHaveLength(3);
      expect(res.body.data.failed).toHaveLength(0);

      // Verify correct target statuses
      const u1 = await prisma.timeEntry.findUnique({ where: { id: approvedByPayroll.id } });
      expect(u1?.status).toBe('APPROVED_BY_SUPERVISOR');

      const u2 = await prisma.timeEntry.findUnique({ where: { id: sentToPayroll.id } });
      expect(u2?.status).toBe('APPROVED_BY_SUPERVISOR');

      const u3 = await prisma.timeEntry.findUnique({ where: { id: approvedBySupervisor.id } });
      expect(u3?.status).toBe('UNDER_REVIEW_BY_SUPERVISOR');
    });

    it('non-payroll user gets 403', async () => {
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });

      const res = await request(app)
        .post('/api/time/bulk-reopen')
        .set('Cookie', `better-auth.session_token=${worker.sessionToken}`)
        .send({ timeEntryIds: ['00000000-0000-0000-0000-000000000001'] });

      expect(res.status).toBe(403);
    });

    it('reports non-reopenable statuses in failed array', async () => {
      const payrollUser = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
      });
      const worker = await createTestUserWithSession(prisma, {
        name: 'Worker',
        permissions: [],
      });
      const { project } = await createProjectWithCustomer();

      const pendingEntry = await prisma.timeEntry.create({
        data: {
          employeeId: worker.employee.id,
          projectId: project.id,
          date: new Date('2025-01-20'),
          weekday: 'MONDAY',
          shift: 'FIRST',
          standardTimeHours: 8,
          overtimeHours: 0,
          doubleTimeHours: 0,
          status: 'PENDING',
          createdByUserId: worker.userId,
        },
      });

      const res = await request(app)
        .post('/api/time/bulk-reopen')
        .set('Cookie', `better-auth.session_token=${payrollUser.sessionToken}`)
        .send({ timeEntryIds: [pendingEntry.id] });

      expect(res.status).toBe(200);
      expect(res.body.data.succeeded).toHaveLength(0);
      expect(res.body.data.failed).toHaveLength(1);
      expect(res.body.data.failed[0].id).toBe(pendingEntry.id);
    });
  });
});
