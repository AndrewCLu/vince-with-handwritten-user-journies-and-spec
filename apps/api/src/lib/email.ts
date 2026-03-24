import { Resend } from 'resend';
import { logger } from './logging.js';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const FROM_EMAIL = process.env.FROM_EMAIL || 'spectra@notifications.cursive.team';

interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

interface SendEmailOptions {
  to: string | string[];
  cc?: string | string[];
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}

/**
 * Sends an email using Resend. Falls back to logging in development when no API key is configured.
 */
export async function sendEmail(options: SendEmailOptions): Promise<void> {
  if (!resend) {
    logger.info(
      {
        to: options.to,
        cc: options.cc,
        subject: options.subject,
        attachmentCount: options.attachments?.length ?? 0,
      },
      'Email would be sent (no RESEND_API_KEY configured)',
    );
    return;
  }

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: options.to,
      cc: options.cc,
      subject: options.subject,
      html: options.html,
      attachments: options.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });
  } catch (error) {
    logger.error({ error, to: options.to, subject: options.subject }, 'Failed to send email');
    throw error;
  }
}
