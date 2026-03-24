import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { parseCalendarDateTime } from '../lib/calendar-time.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions } from '../middleware/permissions.js';
import {
  createCalendarEventSchema,
  updateCalendarEventSchema,
  PERMISSIONS,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type CalendarEventCategory,
  type CalendarEventResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

function toEventResponse(event: {
  id: string;
  title: string;
  startDate: Date;
  endDate: Date;
  allDay: boolean;
  category: string;
  employeeId: number | null;
  employee?: { name: string; lastName?: string | null } | null;
  notes: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}): CalendarEventResponse {
  const category = event.category as CalendarEventCategory;
  return {
    id: event.id,
    title: event.title,
    startDate: event.startDate.toISOString(),
    endDate: event.endDate.toISOString(),
    allDay: event.allDay,
    category,
    categoryColor: CATEGORY_COLORS[category] ?? CATEGORY_COLORS.OTHER,
    categoryLabel: CATEGORY_LABELS[category] ?? CATEGORY_LABELS.OTHER,
    employeeId: event.employeeId,
    employeeName: event.employee ? getFullName(event.employee) : null,
    employeeFirstName: event.employee?.name ?? null,
    employeeLastName: event.employee?.lastName ?? null,
    notes: event.notes,
    createdById: event.createdById,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

const eventInclude = {
  employee: { select: { name: true, lastName: true } },
};

/**
 * GET /api/calendar
 * Returns calendar events overlapping the given month. Optionally filter by category.
 * Query params: month (1-12), year, category (optional)
 * Permission: calendar:view
 */
router.get('/', requireAuth, requirePermissions([PERMISSIONS.CALENDAR_VIEW]), async (req, res) => {
  try {
    const month = parseInt(req.query.month as string);
    const year = parseInt(req.query.year as string);

    if (!month || !year || month < 1 || month > 12) {
      res.status(400).json({ error: 'Valid month (1-12) and year are required' });
      return;
    }

    const startOfMonth = parseCalendarDateTime(
      `${year}-${String(month).padStart(2, '0')}-01T00:00:00`,
    );
    const endMonth = month === 12 ? 1 : month + 1;
    const endYear = month === 12 ? year + 1 : year;
    const endOfMonth = parseCalendarDateTime(
      `${endYear}-${String(endMonth).padStart(2, '0')}-01T00:00:00`,
    );
    if (!startOfMonth || !endOfMonth) {
      res.status(400).json({ error: 'Invalid month/year range' });
      return;
    }

    const where: Record<string, unknown> = {
      startDate: { lt: endOfMonth },
      endDate: { gte: startOfMonth },
    };

    const categoryFilter = req.query.category as string | undefined;
    if (categoryFilter) {
      where.category = categoryFilter;
    }

    const events = await prisma.calendarEvent.findMany({
      where,
      include: eventInclude,
      orderBy: { startDate: 'asc' },
    });

    res.json({ data: events.map(toEventResponse) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch calendar events');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/calendar/:id
 * Returns a single calendar event.
 * Permission: calendar:view
 */
router.get(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.CALENDAR_VIEW]),
  async (req, res) => {
    try {
      const event = await prisma.calendarEvent.findUnique({
        where: { id: req.params.id as string },
        include: eventInclude,
      });

      if (!event) {
        res.status(404).json({ error: 'Calendar event not found' });
        return;
      }

      res.json({ data: toEventResponse(event) });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch calendar event');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/calendar
 * Creates a new calendar event.
 * Permission: calendar:edit
 */
router.post(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.CALENDAR_CREATE_EDIT]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const parsed = createCalendarEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      // All-day events: store dates as midnight UTC directly (no timezone conversion)
      // to avoid date-shifting bugs. Timed events: convert naive ET to UTC.
      const parsedStartDate = parsed.data.allDay
        ? new Date(parsed.data.startDate + 'Z')
        : parseCalendarDateTime(parsed.data.startDate);
      const parsedEndDate = parsed.data.allDay
        ? new Date(parsed.data.endDate + 'Z')
        : parseCalendarDateTime(parsed.data.endDate);
      if (
        !parsedStartDate ||
        !parsedEndDate ||
        isNaN(parsedStartDate.getTime()) ||
        isNaN(parsedEndDate.getTime())
      ) {
        res.status(400).json({ error: 'Invalid startDate or endDate' });
        return;
      }

      const event = await prisma.calendarEvent.create({
        data: {
          title: parsed.data.title,
          startDate: parsedStartDate,
          endDate: parsedEndDate,
          allDay: parsed.data.allDay,
          category: parsed.data.category ?? 'OTHER',
          notes: parsed.data.notes ?? null,
          createdById: authReq.user!.id,
        },
        include: eventInclude,
      });

      res.status(201).json({ data: toEventResponse(event) });
    } catch (error) {
      logger.error({ error }, 'Failed to create calendar event');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/calendar/:id
 * Updates a calendar event.
 * Permission: calendar:edit
 */
router.patch(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.CALENDAR_CREATE_EDIT]),
  async (req, res) => {
    try {
      const existing = await prisma.calendarEvent.findUnique({
        where: { id: req.params.id as string },
      });
      if (!existing) {
        res.status(404).json({ error: 'Calendar event not found' });
        return;
      }

      const parsed = updateCalendarEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const isAllDay = parsed.data.allDay ?? existing.allDay;
      const parsedStartDate = parsed.data.startDate
        ? isAllDay
          ? new Date(parsed.data.startDate + 'Z')
          : parseCalendarDateTime(parsed.data.startDate)
        : undefined;
      const parsedEndDate = parsed.data.endDate
        ? isAllDay
          ? new Date(parsed.data.endDate + 'Z')
          : parseCalendarDateTime(parsed.data.endDate)
        : undefined;
      if (
        (parsed.data.startDate && (!parsedStartDate || isNaN(parsedStartDate.getTime()))) ||
        (parsed.data.endDate && (!parsedEndDate || isNaN(parsedEndDate.getTime())))
      ) {
        res.status(400).json({ error: 'Invalid startDate or endDate' });
        return;
      }

      const newStart = parsedStartDate ?? existing.startDate;
      const newEnd = parsedEndDate ?? existing.endDate;
      if (newEnd < newStart) {
        res.status(400).json({ error: 'endDate must be on or after startDate' });
        return;
      }

      const updateData: Record<string, unknown> = {};
      if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
      if (parsedStartDate !== undefined) updateData.startDate = parsedStartDate;
      if (parsedEndDate !== undefined) updateData.endDate = parsedEndDate;
      if (parsed.data.allDay !== undefined) updateData.allDay = parsed.data.allDay;
      if (parsed.data.category !== undefined) updateData.category = parsed.data.category;
      if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;

      const updated = await prisma.calendarEvent.update({
        where: { id: req.params.id as string },
        data: updateData,
        include: eventInclude,
      });

      res.json({ data: toEventResponse(updated) });
    } catch (error) {
      logger.error({ error }, 'Failed to update calendar event');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/calendar/:id
 * Deletes a calendar event.
 * Permission: calendar:edit
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.CALENDAR_CREATE_EDIT]),
  async (req, res) => {
    try {
      const event = await prisma.calendarEvent.findUnique({
        where: { id: req.params.id as string },
      });
      if (!event) {
        res.status(404).json({ error: 'Calendar event not found' });
        return;
      }

      await prisma.calendarEvent.delete({ where: { id: req.params.id as string } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete calendar event');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
