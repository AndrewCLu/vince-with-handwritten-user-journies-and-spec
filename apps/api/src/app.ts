import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth.js';
import { httpLogger, logger } from './lib/logging.js';
import { initSentry, Sentry } from './lib/monitoring.js';
import employeesRouter from './routes/employees.js';
import customersRouter from './routes/customers.js';
import projectsRouter from './routes/projects.js';
import timeRouter from './routes/time.js';
import timeSheetsRouter from './routes/time-sheets.js';
import materialEntriesRouter from './routes/material-entries.js';
import rentalEntriesRouter from './routes/rental-entries.js';
import toolsGeneralEntriesRouter from './routes/tools-general-entries.js';
import subcontractorEntriesRouter from './routes/subcontractor-entries.js';
import dailyLogsRouter from './routes/daily-logs.js';
import tmSheetsRouter from './routes/tm-sheets.js';
import changeOrdersRouter from './routes/change-orders.js';
import committedCostsRouter from './routes/committed-costs.js';
import billingRouter from './routes/billing.js';
import payrollRouter from './routes/payroll.js';
import alertsRouter from './routes/alerts.js';
import approvalsRouter from './routes/approvals.js';
import remindersRouter from './routes/reminders.js';
import calendarRouter from './routes/calendar.js';
import timeOffRouter from './routes/time-off.js';
import adminRouter from './routes/admin.js';
import ocrRouter from './routes/ocr.js';
import storageRouter from './routes/storage.js';
import equipmentRouter from './routes/equipment.js';
import accountRouter from './routes/account.js';
import expensesRouter from './routes/expenses.js';
import expenseCategoriesRouter from './routes/expense-categories.js';
import bugReportsRouter from './routes/bug-reports.js';

// Initialize Sentry
initSentry();

const app = express();
const authHandler = toNodeHandler(auth);

// CORS - in development, allow local network IPs for mobile testing
const allowedOrigins = [
  process.env.WEB_URL || 'http://localhost:3000',
  process.env.MOBILE_URL || 'exp://localhost:8081',
  process.env.PWA_URL || 'http://localhost:3002',
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else if (
        process.env.NODE_ENV !== 'production' &&
        origin.match(
          /^https?:\/\/(localhost|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/,
        )
      ) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  }),
);

// Pino HTTP logger
app.use(httpLogger);

// IMPORTANT: BetterAuth handler MUST be mounted BEFORE express.json()
// Placing express.json() before the BetterAuth handler will cause auth requests to hang.
app.all('/api/auth/*', (req, res) => {
  // Backward compatibility for clients posting to /api/auth/sign-in.
  // BetterAuth email/password endpoint is /api/auth/sign-in/email.
  if (req.path === '/api/auth/sign-in') {
    const queryStart = req.originalUrl.indexOf('?');
    const querySuffix = queryStart >= 0 ? req.originalUrl.slice(queryStart) : '';
    req.url = `/api/auth/sign-in/email${querySuffix}`;
  }
  authHandler(req, res);
});

// Body parsing - after BetterAuth handler
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/employees', employeesRouter);
app.use('/api/customers', customersRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/time', timeRouter);
app.use('/api/time-sheets', timeSheetsRouter);
app.use('/api/material-entries', materialEntriesRouter);
app.use('/api/rental-entries', rentalEntriesRouter);
app.use('/api/tools-general-entries', toolsGeneralEntriesRouter);
app.use('/api/subcontractor-entries', subcontractorEntriesRouter);
app.use('/api/daily-logs', dailyLogsRouter);
app.use('/api/tm-sheets', tmSheetsRouter);
app.use('/api/change-orders', changeOrdersRouter);
app.use('/api/committed-costs', committedCostsRouter);
app.use('/api/billing', billingRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/approvals', approvalsRouter);
app.use('/api/reminders', remindersRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/time-off', timeOffRouter);
app.use('/api/admin', adminRouter);
app.use('/api/ocr', ocrRouter);
app.use('/api/storage', storageRouter);
app.use('/api/equipment', equipmentRouter);
app.use('/api/account', accountRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/expense-categories', expenseCategoriesRouter);
app.use('/api/bug-reports', bugReportsRouter);

// Sentry error handler
if (process.env.SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ error: err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
