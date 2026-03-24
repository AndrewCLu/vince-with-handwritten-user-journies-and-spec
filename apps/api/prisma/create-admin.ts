/**
 * Production admin bootstrap script.
 *
 * Creates the initial admin user with all permissions. Intended for first-time
 * setup in production where the seed script refuses to run.
 *
 * Usage:
 *   pnpm db:create-admin <email> <password>
 *   # or via env vars:
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=secret pnpm db:create-admin
 */

import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';
import { v4 as uuid } from 'uuid';
import { ALL_PERMISSIONS } from '@spectra/shared';

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2] || process.env.ADMIN_EMAIL;
  const password = process.argv[3] || process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error(
      'Usage: create-admin <email> <password>\n' +
        '  or set ADMIN_EMAIL and ADMIN_PASSWORD environment variables.',
    );
    process.exit(1);
  }

  // ── Idempotency: check if user already exists ───────────────────────
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    console.log(
      `User with email "${email}" already exists (id: ${existingUser.id}). Nothing to do.`,
    );
    return;
  }

  const existingEmployee = await prisma.employee.findFirst({
    where: { companyEmail: email },
  });
  if (existingEmployee) {
    console.log(
      `Employee with companyEmail "${email}" already exists (id: ${existingEmployee.id}) but has no user record. ` +
        'Please resolve this manually.',
    );
    process.exit(1);
  }

  // ── Ensure an OFFICE department exists ──────────────────────────────
  let department = await prisma.department.findUnique({ where: { name: 'OFFICE' } });
  if (!department) {
    department = await prisma.department.create({
      data: { id: uuid(), name: 'OFFICE', isActive: true },
    });
    console.log('Created OFFICE department.');
  }

  // ── Create Employee ─────────────────────────────────────────────────
  const employee = await prisma.employee.create({
    data: {
      name: 'Admin',
      employeeNumber: 'ADMIN-001',
      companyEmail: email,
      isHourly: false,
      isProjectManager: true,
      departmentId: department.id,
      workersCompRate: 0,
      isActive: true,
    },
  });
  console.log(`Created employee (id: ${employee.id}).`);

  // ── Create User + Account (BetterAuth credential provider) ─────────
  const now = new Date();
  const userId = uuid();
  const hashedPw = await hashPassword(password);

  await prisma.user.create({
    data: {
      id: userId,
      name: 'Admin',
      email,
      emailVerified: true,
      employeeId: employee.id,
      createdAt: now,
      updatedAt: now,
    },
  });

  await prisma.account.create({
    data: {
      id: uuid(),
      userId,
      accountId: userId,
      providerId: 'credential',
      password: hashedPw,
      createdAt: now,
      updatedAt: now,
    },
  });

  await prisma.employee.update({
    where: { id: employee.id },
    data: { userId },
  });

  console.log(`Created user (id: ${userId}).`);

  // ── Grant all permissions ───────────────────────────────────────────
  for (const perm of ALL_PERMISSIONS) {
    await prisma.employeePermission.create({
      data: { employeeId: employee.id, permissionName: perm },
    });
  }
  console.log(`Granted ${ALL_PERMISSIONS.length} permissions.`);

  console.log(`\nAdmin user "${email}" created successfully.`);
}

main()
  .catch((err) => {
    console.error('Failed to create admin user:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
