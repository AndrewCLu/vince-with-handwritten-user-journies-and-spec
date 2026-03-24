import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { setupTestDatabase, teardownTestDatabase } from '../test/integration-setup.js';
import { cleanDatabase, createTestUserWithSession } from '../test/helpers.js';
import app from '../app.js';

describe('Calendar API', () => {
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

  describe('GET /api/calendar', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/calendar?month=2&year=2026');
      expect(res.status).toBe(401);
    });

    it('requires calendar:view permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: [],
      });
      const res = await request(app)
        .get('/api/calendar?month=2&year=2026')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);
      expect(res.status).toBe(403);
    });

    it('returns 400 for missing month/year', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });
      const res = await request(app)
        .get('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);
      expect(res.status).toBe(400);
    });

    it('returns events for the given month', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      await prisma.calendarEvent.create({
        data: {
          title: 'Feb Event',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      await prisma.calendarEvent.create({
        data: {
          title: 'March Event',
          startDate: new Date('2026-03-15T09:00:00Z'),
          endDate: new Date('2026-03-15T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      const res = await request(app)
        .get('/api/calendar?month=2&year=2026')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe('Feb Event');
      expect(res.body.data[0].category).toBe('OTHER');
      expect(res.body.data[0].categoryColor).toBeTruthy();
    });

    it('filters by category', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      await prisma.calendarEvent.create({
        data: {
          title: 'PTO Event',
          startDate: new Date('2026-02-10T00:00:00Z'),
          endDate: new Date('2026-02-10T23:59:59Z'),
          allDay: true,
          category: 'PTO',
          createdById: userId,
        },
      });
      await prisma.calendarEvent.create({
        data: {
          title: 'Meeting',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T10:00:00Z'),
          category: 'MEETING',
          createdById: userId,
        },
      });

      const res = await request(app)
        .get('/api/calendar?month=2&year=2026&category=PTO')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe('PTO Event');
    });

    it('returns multi-day events that overlap the month', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      await prisma.calendarEvent.create({
        data: {
          title: 'Overlap Event',
          startDate: new Date('2026-01-28T00:00:00Z'),
          endDate: new Date('2026-02-03T00:00:00Z'),
          allDay: true,
          createdById: userId,
        },
      });

      const res = await request(app)
        .get('/api/calendar?month=2&year=2026')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe('Overlap Event');
    });
  });

  describe('GET /api/calendar/:id', () => {
    it('returns a single event', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      const event = await prisma.calendarEvent.create({
        data: {
          title: 'Test Event',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      const res = await request(app)
        .get(`/api/calendar/${event.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Test Event');
      expect(res.body.data.employeeName).toBeNull();
    });

    it('returns 404 for missing event', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      const res = await request(app)
        .get('/api/calendar/non-existent-id')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/calendar', () => {
    it('creates an event with category', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          title: 'Team Meeting',
          startDate: '2026-02-15T09:00:00Z',
          endDate: '2026-02-15T10:00:00Z',
          allDay: false,
          category: 'MEETING',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe('Team Meeting');
      expect(res.body.data.category).toBe('MEETING');
    });

    it('defaults category to OTHER', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          title: 'Random Event',
          startDate: '2026-02-15T09:00:00Z',
          endDate: '2026-02-15T10:00:00Z',
          allDay: false,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.category).toBe('OTHER');
    });

    it('requires calendar:edit permission', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          title: 'Test',
          startDate: '2026-02-15T09:00:00Z',
          endDate: '2026-02-15T10:00:00Z',
        });

      expect(res.status).toBe(403);
    });

    it('interprets timezone-naive timed inputs as Eastern time', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          title: 'Naive Eastern Time',
          startDate: '2026-03-11T09:00:00',
          endDate: '2026-03-11T17:00:00',
          allDay: false,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.startDate).toBe('2026-03-11T13:00:00.000Z');
      expect(res.body.data.endDate).toBe('2026-03-11T21:00:00.000Z');
    });

    it('returns 400 for missing required fields', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 400 when endDate is before startDate', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .post('/api/calendar')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({
          title: 'Invalid',
          startDate: '2026-02-20T17:00:00Z',
          endDate: '2026-02-20T09:00:00Z',
          allDay: false,
        });

      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /api/calendar/:id', () => {
    it('updates event fields', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const event = await prisma.calendarEvent.create({
        data: {
          title: 'Original Title',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      const res = await request(app)
        .patch(`/api/calendar/${event.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({ title: 'Updated Title', allDay: true, category: 'MEETING' });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Updated Title');
      expect(res.body.data.allDay).toBe(true);
      expect(res.body.data.category).toBe('MEETING');
    });

    it('returns 404 for missing event', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .patch('/api/calendar/non-existent-id')
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({ title: 'Updated' });

      expect(res.status).toBe(404);
    });

    it('returns 400 when updated dates create invalid range', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const event = await prisma.calendarEvent.create({
        data: {
          title: 'Test',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      const res = await request(app)
        .patch(`/api/calendar/${event.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`)
        .send({ startDate: '2026-02-15T09:00:00Z' });

      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /api/calendar/:id', () => {
    it('deletes an event', async () => {
      const { sessionToken, userId } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const event = await prisma.calendarEvent.create({
        data: {
          title: 'To Delete',
          startDate: new Date('2026-02-10T09:00:00Z'),
          endDate: new Date('2026-02-10T17:00:00Z'),
          allDay: false,
          createdById: userId,
        },
      });

      const res = await request(app)
        .delete(`/api/calendar/${event.id}`)
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.success).toBe(true);

      const deleted = await prisma.calendarEvent.findUnique({ where: { id: event.id } });
      expect(deleted).toBeNull();
    });

    it('returns 404 for missing event', async () => {
      const { sessionToken } = await createTestUserWithSession(prisma, {
        permissions: ['calendar:view', 'calendar:edit'],
      });

      const res = await request(app)
        .delete('/api/calendar/non-existent-id')
        .set('Cookie', `better-auth.session_token=${sessionToken}`);

      expect(res.status).toBe(404);
    });
  });
});
