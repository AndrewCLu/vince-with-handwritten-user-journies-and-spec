import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { v4 as uuid } from 'uuid';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Employees API', () => {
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

  describe('GET /api/employees/basic-info', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/employees/basic-info');
      expect(res.status).toBe(401);
    });

    it('returns employee list for authorized user', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:view_field'],
      });

      const res = await request(app)
        .get('/api/employees/basic-info')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data[0]).toHaveProperty('id');
      expect(res.body.data[0]).toHaveProperty('name');
      expect(res.body.data[0]).toHaveProperty('employeeNumber');
    });

    it('allows users with employee create permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Field Manager',
        permissions: ['employees:create_field'],
      });

      const res = await request(app)
        .get('/api/employees/basic-info')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('returns 403 without employees view permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'No Perms User',
        permissions: [],
      });

      const res = await request(app)
        .get('/api/employees/basic-info')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/employees/form-options', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/employees/form-options');
      expect(res.status).toBe(401);
    });

    it('returns 403 without employees create/payroll/admin permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:view_field'],
      });

      const res = await request(app)
        .get('/api/employees/form-options')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(403);
    });

    it('returns all departments for payroll users', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['payroll'],
      });

      const fieldDepartmentId = uuid();
      const officeDepartmentId = uuid();

      await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: fieldDepartmentId, name: 'FIELD', isActive: true },
      });
      await prisma.department.create({
        data: { id: officeDepartmentId, name: 'OFFICE', isActive: true },
      });

      const res = await request(app)
        .get('/api/employees/form-options')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      const departmentNames = res.body.data.departments.map(
        (department: { name: string }) => department.name,
      );
      expect(departmentNames).toContain('FIELD');
      expect(departmentNames).toContain('OFFICE');
    });

    it('returns only field departments for employees:create_field users', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:create_field'],
      });

      const homeBaseId = uuid();
      const benefitsId = uuid();
      const fieldDepartmentId = uuid();
      const officeDepartmentId = uuid();

      await prisma.homeBase.create({
        data: {
          id: homeBaseId,
          title: 'Union',
          isActive: true,
        },
      });
      await prisma.payClassification.create({
        data: {
          id: uuid(),
          homeBaseId,
          title: 'Journeyman',
          isSalary: false,
          hourlyRate: 45,
          isActive: true,
        },
      });
      await prisma.benefits.create({
        data: {
          id: benefitsId,
          title: 'Union Benefits',
          isActive: true,
        },
      });
      await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: fieldDepartmentId, name: 'FIELD', isActive: true },
      });
      await prisma.department.create({
        data: { id: officeDepartmentId, name: 'OFFICE', isActive: true },
      });

      const res = await request(app)
        .get('/api/employees/form-options')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.homeBases).toHaveLength(1);
      expect(res.body.data.payClassifications).toHaveLength(1);
      expect(res.body.data.benefits).toHaveLength(1);
      expect(res.body.data.departments).toHaveLength(1);
      expect(res.body.data.departments[0].name).toBe('FIELD');
    });
  });

  describe('GET /api/employees/detailed-info', () => {
    it('returns account status for not invited, invite sent, and linked employees', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:view_all'],
      });

      const officeDept = await prisma.department.upsert({
        where: { name: 'OFFICE' },
        update: {},
        create: { id: uuid(), name: 'OFFICE', isActive: true },
      });

      const inviteSentEmployee = await prisma.employee.create({
        data: {
          name: 'Invite Sent Employee',
          employeeNumber: 'INV-SENT-001',
          companyEmail: 'invite.sent@spectra.com',
          isHourly: false,
          departmentId: officeDept.id,
          isActive: true,
        },
      });

      await prisma.employeeInvitation.create({
        data: {
          employeeId: inviteSentEmployee.id,
          email: inviteSentEmployee.companyEmail!,
          isActive: true,
          isRedeemed: false,
        },
      });

      const notInvitedEmployee = await prisma.employee.create({
        data: {
          name: 'Not Invited Employee',
          employeeNumber: 'NOT-INV-001',
          companyEmail: 'not.invited@spectra.com',
          isHourly: false,
          departmentId: officeDept.id,
          isActive: true,
        },
      });

      const linkedUserId = uuid();
      const linkedEmployee = await prisma.employee.create({
        data: {
          name: 'Linked Employee',
          employeeNumber: 'LINKED-001',
          companyEmail: 'linked.employee@spectra.com',
          isHourly: false,
          departmentId: officeDept.id,
          isActive: true,
          userId: linkedUserId,
        },
      });

      await prisma.user.create({
        data: {
          id: linkedUserId,
          name: 'Linked Employee User',
          email: 'linked.user@spectra.com',
          emailVerified: true,
          employeeId: linkedEmployee.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      const res = await request(app)
        .get('/api/employees/detailed-info')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);

      const statusesById = new Map<number, string>(
        res.body.data.map((employee: { id: number; accountStatus: string }) => [
          employee.id,
          employee.accountStatus,
        ]),
      );

      expect(statusesById.get(inviteSentEmployee.id)).toBe('INVITE_SENT');
      expect(statusesById.get(notInvitedEmployee.id)).toBe('NOT_INVITED');
      expect(statusesById.get(linkedEmployee.id)).toBe('LINKED');
    });
  });

  describe('POST /api/employees', () => {
    it('creates an employee with proper permissions', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:create_field'],
      });

      const dept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });

      const res = await request(app)
        .post('/api/employees')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'New Employee',
          employeeNumber: 'EMP-100',
          companyEmail: 'new@spectra.com',
          isHourly: true,
          departmentId: dept.id,
          isActive: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.name).toBe('New Employee');
      expect(res.body.data.employeeNumber).toBe('EMP-100');
    });

    it('returns 409 when company email already exists', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:create_field'],
      });

      const dept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });

      await prisma.employee.create({
        data: {
          name: 'Existing Employee',
          employeeNumber: 'EMP-DUP-001',
          companyEmail: 'duplicate.employee@spectra.com',
          isHourly: true,
          departmentId: dept.id,
          isActive: true,
        },
      });

      const res = await request(app)
        .post('/api/employees')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'New Employee',
          employeeNumber: 'EMP-DUP-002',
          companyEmail: 'duplicate.employee@spectra.com',
          isHourly: true,
          departmentId: dept.id,
          isActive: true,
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe('An employee with this email already exists');
    });

    it('returns 400 for invalid data', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:create_field'],
      });

      const res = await request(app)
        .post('/api/employees')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({ name: 'Missing fields' });

      expect(res.status).toBe(400);
    });

    it('returns 403 without employees create permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:view_field'],
      });

      const dept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });

      const res = await request(app)
        .post('/api/employees')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          name: 'New Employee',
          employeeNumber: 'EMP-101',
          companyEmail: 'new2@spectra.com',
          isHourly: true,
          departmentId: dept.id,
          isActive: true,
        });

      expect(res.status).toBe(403);
    });
  });

  describe('PUT /api/employees/:id', () => {
    it('updates an employee', async () => {
      const { employee, sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:create_field'],
      });

      const res = await request(app)
        .put(`/api/employees/${employee.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({ name: 'Updated Name' });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Updated Name');
    });
  });

  describe('PATCH /api/employees/:id/administrative-settings', () => {
    it('allows payroll users to update administrative settings', async () => {
      const officeDept = await prisma.department.upsert({
        where: { name: 'OFFICE' },
        update: {},
        create: { id: uuid(), name: 'OFFICE', isActive: true },
      });
      const fieldDept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });
      const homeBase = await prisma.homeBase.create({
        data: { id: uuid(), title: 'IBEW 200', isActive: true },
      });
      const payClassification = await prisma.payClassification.create({
        data: {
          id: uuid(),
          homeBaseId: homeBase.id,
          title: 'Foreman',
          isSalary: false,
          hourlyRate: 52,
          isActive: true,
        },
      });
      const benefits = await prisma.benefits.create({
        data: {
          id: uuid(),
          title: 'Office Plus',
          isActive: true,
        },
      });

      const employee = await prisma.employee.create({
        data: {
          name: 'Alex Apprentice',
          employeeNumber: 'EMP-ADMIN-001',
          companyEmail: 'alex.admin.settings@spectra.com',
          isHourly: true,
          departmentId: fieldDept.id,
          isActive: true,
        },
      });

      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Payroll User',
        permissions: ['payroll'],
        departmentId: officeDept.id,
      });

      const res = await request(app)
        .patch(`/api/employees/${employee.id}/administrative-settings`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          departmentId: officeDept.id,
          defaultHomeBaseId: homeBase.id,
          defaultPayClassificationId: payClassification.id,
          defaultBenefitsId: benefits.id,
        });

      expect(res.status).toBe(200);

      const updated = await prisma.employee.findUnique({
        where: { id: employee.id },
      });
      expect(updated?.departmentId).toBe(officeDept.id);
      expect(updated?.defaultHomeBaseId).toBe(homeBase.id);
      expect(updated?.defaultPayClassificationId).toBe(payClassification.id);
      expect(updated?.defaultBenefitsId).toBe(benefits.id);
    });

    it('rejects pay classification when home base is missing', async () => {
      const fieldDept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });
      const homeBase = await prisma.homeBase.create({
        data: { id: uuid(), title: 'Local 100', isActive: true },
      });
      const payClassification = await prisma.payClassification.create({
        data: {
          id: uuid(),
          homeBaseId: homeBase.id,
          title: 'Journeyman',
          isSalary: false,
          hourlyRate: 48,
          isActive: true,
        },
      });

      const { employee, sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['employees:create_all'],
        departmentId: fieldDept.id,
      });

      const res = await request(app)
        .patch(`/api/employees/${employee.id}/administrative-settings`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          departmentId: fieldDept.id,
          defaultHomeBaseId: null,
          defaultPayClassificationId: payClassification.id,
          defaultBenefitsId: null,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Home base is required');
    });
  });

  describe('POST /api/employees/invite', () => {
    it('returns employee details with invite-sent account status after inviting', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:create_all', 'employees:view_all'],
      });

      const officeDept = await prisma.department.upsert({
        where: { name: 'OFFICE' },
        update: {},
        create: { id: uuid(), name: 'OFFICE', isActive: true },
      });

      const employee = await prisma.employee.create({
        data: {
          name: 'Invite Target',
          employeeNumber: 'INV-TARGET-001',
          companyEmail: 'invite.target@spectra.com',
          isHourly: false,
          departmentId: officeDept.id,
          isActive: true,
        },
      });

      const inviteRes = await request(app)
        .post('/api/employees/invite')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          employeeId: employee.id,
          email: employee.companyEmail,
        });

      expect(inviteRes.status).toBe(201);
      expect(inviteRes.body.data).toHaveProperty('invitationId');

      const detailsRes = await request(app)
        .get(`/api/employees/${employee.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(detailsRes.status).toBe(200);
      expect(detailsRes.body.data.accountStatus).toBe('INVITE_SENT');
    });
  });

  describe('POST /api/auth/sign-up/email', () => {
    it('redeems invitation and links user to employee', async () => {
      const officeDept = await prisma.department.upsert({
        where: { name: 'OFFICE' },
        update: {},
        create: { id: uuid(), name: 'OFFICE', isActive: true },
      });

      const email = `invite-redeem-${uuid().slice(0, 8)}@spectra.com`;
      const employee = await prisma.employee.create({
        data: {
          name: 'Invite Redeem Employee',
          employeeNumber: `INV-REDEEM-${uuid().slice(0, 6).toUpperCase()}`,
          companyEmail: email,
          isHourly: false,
          departmentId: officeDept.id,
          isActive: true,
        },
      });

      const invitation = await prisma.employeeInvitation.create({
        data: {
          employeeId: employee.id,
          email,
          isActive: true,
          isRedeemed: false,
        },
      });

      const signupRes = await request(app).post('/api/auth/sign-up/email').send({
        name: employee.name,
        email,
        password: 'Password123!',
        inviteCode: invitation.id,
      });

      expect(signupRes.status).toBe(200);

      const linkedEmployee = await prisma.employee.findUnique({
        where: { id: employee.id },
        select: { userId: true },
      });
      expect(linkedEmployee?.userId).toBeTruthy();

      const linkedUser = await prisma.user.findUnique({
        where: { id: linkedEmployee!.userId! },
        select: { employeeId: true, email: true },
      });
      expect(linkedUser?.employeeId).toBe(employee.id);
      expect(linkedUser?.email).toBe(email);

      const redeemedInvitation = await prisma.employeeInvitation.findUnique({
        where: { employeeId: employee.id },
        select: { isActive: true, isRedeemed: true },
      });
      expect(redeemedInvitation?.isRedeemed).toBe(true);
      expect(redeemedInvitation?.isActive).toBe(false);
    });
  });

  describe('DELETE /api/employees/:id', () => {
    it('soft-deletes an employee', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        name: 'Admin',
        permissions: ['employees:create_field'],
      });

      // Create a department and a second employee to delete
      const dept = await prisma.department.upsert({
        where: { name: 'FIELD' },
        update: {},
        create: { id: uuid(), name: 'FIELD', isActive: true },
      });
      const emp = await prisma.employee.create({
        data: {
          name: 'To Delete',
          employeeNumber: 'DEL-001',
          companyEmail: 'del@spectra.com',
          isHourly: true,
          departmentId: dept.id,
          isActive: true,
        },
      });

      const res = await request(app)
        .delete(`/api/employees/${emp.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);

      const updated = await prisma.employee.findUnique({ where: { id: emp.id } });
      expect(updated?.isActive).toBe(false);
    });
  });
});
