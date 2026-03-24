import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Material Entries API', () => {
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

    return project;
  }

  it('creates a material entry as a draft and finalizes it', async () => {
    const { employee, sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['accounts_payable'],
    });
    const project = await createProjectWithCustomer();

    const createRes = await request(app)
      .post('/api/material-entries')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        employeeId: employee.id,
        date: '2026-03-02',
        vendor: 'Supply Depot',
        amount: 42.5,
        isDraft: true,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isDraft).toBe(true);
    expect(createRes.body.data.isSentToAccountsPayable).toBe(false);

    // Finalize the draft
    const finalizeRes = await request(app)
      .put(`/api/material-entries/${createRes.body.data.id}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({ isDraft: false });

    expect(finalizeRes.status).toBe(200);
    expect(finalizeRes.body.data.isDraft).toBe(false);
    expect(finalizeRes.body.data.isSentToAccountsPayable).toBe(true);
  });

  it('updates committed cost amountInvoiced when an approved material entry is linked after approval', async () => {
    const { employee, sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['accounts_payable'],
    });
    const project = await createProjectWithCustomer();

    const committedCost = await prisma.committedCostEntry.create({
      data: {
        projectId: project.id,
        vendorName: 'Alpha Supply',
        poNumber: 'PO-ALPHA-001',
        amountInvoiced: 0,
      },
    });

    const createRes = await request(app)
      .post('/api/material-entries')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        employeeId: employee.id,
        date: '2026-03-02',
        vendor: 'Supply Depot',
        amount: 345.67,
        poNumber: 'PO-OLD-001',
      });

    expect(createRes.status).toBe(201);

    const approveRes = await request(app)
      .post(`/api/material-entries/${createRes.body.data.id}/approve`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send();

    expect(approveRes.status).toBe(200);

    const updateRes = await request(app)
      .put(`/api/material-entries/${createRes.body.data.id}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        poNumber: committedCost.poNumber,
        committedCostEntryId: committedCost.id,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.committedCostEntryId).toBe(committedCost.id);

    const refreshedCommittedCost = await prisma.committedCostEntry.findUnique({
      where: { id: committedCost.id },
    });
    expect(refreshedCommittedCost?.amountInvoiced).toBe(345.67);
  });

  it('moves and removes committed cost invoiced amounts when a linked approved material entry is changed or deleted', async () => {
    const { employee, sessionToken } = await createTestUserWithSession(prisma, {
      permissions: ['accounts_payable'],
    });
    const project = await createProjectWithCustomer();

    const committedCostA = await prisma.committedCostEntry.create({
      data: {
        projectId: project.id,
        vendorName: 'Vendor A',
        poNumber: 'PO-A',
        amountInvoiced: 0,
      },
    });
    const committedCostB = await prisma.committedCostEntry.create({
      data: {
        projectId: project.id,
        vendorName: 'Vendor B',
        poNumber: 'PO-B',
        amountInvoiced: 0,
      },
    });

    const createRes = await request(app)
      .post('/api/material-entries')
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        projectId: project.id,
        employeeId: employee.id,
        date: '2026-03-02',
        vendor: 'Supply Depot',
        amount: 100,
        poNumber: 'PO-A',
        committedCostEntryId: committedCostA.id,
      });

    expect(createRes.status).toBe(201);

    const entryId = createRes.body.data.id as string;

    const approveRes = await request(app)
      .post(`/api/material-entries/${entryId}/approve`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send();

    expect(approveRes.status).toBe(200);

    let refreshedA = await prisma.committedCostEntry.findUnique({
      where: { id: committedCostA.id },
    });
    expect(refreshedA?.amountInvoiced).toBe(100);

    const updateRes = await request(app)
      .put(`/api/material-entries/${entryId}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`)
      .send({
        amount: 250,
        poNumber: 'PO-B',
        committedCostEntryId: committedCostB.id,
      });

    expect(updateRes.status).toBe(200);

    refreshedA = await prisma.committedCostEntry.findUnique({ where: { id: committedCostA.id } });
    const refreshedB = await prisma.committedCostEntry.findUnique({
      where: { id: committedCostB.id },
    });
    expect(refreshedA?.amountInvoiced).toBe(0);
    expect(refreshedB?.amountInvoiced).toBe(250);

    const deleteRes = await request(app)
      .delete(`/api/material-entries/${entryId}`)
      .set('Cookie', `better-auth.session_token=${sessionToken}`);

    expect(deleteRes.status).toBe(200);

    const afterDeleteB = await prisma.committedCostEntry.findUnique({
      where: { id: committedCostB.id },
    });
    expect(afterDeleteB?.amountInvoiced).toBe(0);
  });
});
