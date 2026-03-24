import { PrismaClient } from '@prisma/client';
import express from 'express';
import type { Express } from 'express';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';

/**
 * Signs a cookie value the same way BetterAuth (better-call) does:
 * HMAC-SHA256 with standard base64 encoding, format: value.signature
 */
async function signSessionCookie(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  const base64Sig = btoa(String.fromCharCode(...new Uint8Array(signature)));
  return encodeURIComponent(`${value}.${base64Sig}`);
}

let testPrisma: PrismaClient | null = null;

/**
 * Gets or creates a PrismaClient for tests.
 * Uses DATABASE_URL from environment (set by test setup).
 */
export function getTestPrisma(): PrismaClient {
  if (!testPrisma) {
    testPrisma = new PrismaClient({
      datasourceUrl: process.env.DATABASE_URL,
    });
  }
  return testPrisma;
}

/**
 * Disconnects the test PrismaClient.
 */
export async function disconnectTestPrisma(): Promise<void> {
  if (testPrisma) {
    await testPrisma.$disconnect();
    testPrisma = null;
  }
}

/**
 * Cleans all data from the test database.
 */
export async function cleanDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.payrollBenefitSnapshot.deleteMany();
  await prisma.payrollEntry.deleteMany();
  await prisma.payrollRun.deleteMany();
  await prisma.alertRecipient.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.timeOffRequest.deleteMany();
  await prisma.calendarEvent.deleteMany();
  await prisma.reminder.deleteMany();
  await prisma.subcontractorLogEntry.deleteMany();
  await prisma.dailyLogEntry.deleteMany();
  await prisma.tmSubcontractorEntry.deleteMany();
  await prisma.tmEquipmentEntry.deleteMany();
  await prisma.tmEmployeeEntry.deleteMany();
  await prisma.tmSheet.deleteMany();
  await prisma.projectTmRecipient.deleteMany();
  await prisma.vendorInvoice.deleteMany();
  await prisma.committedCostEntry.deleteMany();
  await prisma.changeOrderEntry.deleteMany();
  await prisma.billingEntry.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.timeSheet.deleteMany();
  await prisma.materialEntry.deleteMany();
  await prisma.rentalEntry.deleteMany();
  await prisma.toolsGeneralExpenseEntry.deleteMany();
  await prisma.subcontractorEntry.deleteMany();
  await prisma.employeePermission.deleteMany();
  await prisma.employeeInvitation.deleteMany();
  await prisma.project.deleteMany();
  await prisma.customerRepresentative.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.benefitLineItem.deleteMany();
  await prisma.benefits.deleteMany();
  await prisma.payClassification.deleteMany();
  await prisma.homeBase.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.user.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.department.deleteMany();
}

/**
 * Creates a test employee with a linked user and session.
 * Returns the employee, user, and a session token for API requests.
 */
export async function createTestUserWithSession(
  prisma: PrismaClient,
  options?: {
    name?: string;
    permissions?: string[];
    isHourly?: boolean;
    supervisorId?: number;
    departmentId?: string;
  },
) {
  const employeeNumber = `TEST-${uuid().slice(0, 8)}`;
  const email = `${employeeNumber.toLowerCase()}@test.com`;
  const userId = uuid();
  const sessionId = uuid();
  const sessionToken = uuid();

  // Use provided departmentId or create a default one
  let departmentId = options?.departmentId;
  if (!departmentId) {
    const dept = await prisma.department.upsert({
      where: { name: 'FIELD' },
      update: {},
      create: { id: uuid(), name: 'FIELD', isActive: true },
    });
    departmentId = dept.id;
  }

  const employee = await prisma.employee.create({
    data: {
      name: options?.name || 'Test User',
      employeeNumber,
      companyEmail: email,
      isHourly: options?.isHourly ?? true,
      departmentId,
      isActive: true,
      userId,
      ...(options?.supervisorId ? { supervisorId: options.supervisorId } : {}),
    },
  });

  await prisma.user.create({
    data: {
      id: userId,
      name: employee.name,
      email,
      emailVerified: true,
      employeeId: employee.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      token: sessionToken,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  if (options?.permissions) {
    for (const perm of options.permissions) {
      await prisma.employeePermission.create({
        data: { employeeId: employee.id, permissionName: perm },
      });
    }
  }

  // Sign the session token cookie the same way BetterAuth (better-call) does.
  // BetterAuth reads secret from: options.secret || BETTER_AUTH_SECRET || AUTH_SECRET || DEFAULT_SECRET
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'better-auth-secret-12345678901234567890';
  const signedCookieValue = await signSessionCookie(sessionToken, secret);

  return { employee, userId, sessionToken: signedCookieValue };
}
