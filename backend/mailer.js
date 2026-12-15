import nodemailer from 'nodemailer';
import { getDb } from './db.js';

const notifiedTicketCache = new Set();
let cachedTransporter = null;
let cachedTransportKey = '';

function isPlaceholder(val) {
  if (!val) return true;
  const trimmed = String(val).trim();
  return !trimmed || (trimmed.startsWith('<') && trimmed.endsWith('>'));
}

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from =
    (process.env.SMTP_FROM || '').trim() ||
    (user ? `GROBOT Maintenance <${user}>` : 'GROBOT Maintenance <no-reply@grobot.retail>');

  const configured =
    !isPlaceholder(host) && !isPlaceholder(user) && !isPlaceholder(pass);

  return { host, port, secure, user, pass, from, configured };
}

function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;
  if (cachedTransporter && cachedTransportKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
  cachedTransportKey = key;
  return cachedTransporter;
}

async function hasAlreadyEmailed(ticketId) {
  if (!ticketId) return false;
  if (notifiedTicketCache.has(ticketId)) return true;
  try {
    const db = await getDb();
    const existing = await db
      .collection('fault_email_logs')
      .findOne({ ticket_id: ticketId, status: 'sent' });
    if (existing) {
      notifiedTicketCache.add(ticketId);
      return true;
    }
  } catch {
    // MongoDB unavailable; rely on in-memory cache
  }
  return false;
}

async function recordEmailLog(entry) {
  if (entry.status === 'sent' && entry.ticket_id) {
    notifiedTicketCache.add(entry.ticket_id);
  }
  try {
    const db = await getDb();
    await db.collection('fault_email_logs').updateOne(
      { ticket_id: entry.ticket_id },
      { $set: entry },
      { upsert: true }
    );
  } catch {
    // Ignore DB errors so email delivery never blocks
  }
}

export function getMailerStatus() {
  const cfg = getSmtpConfig();
  const autoEmailEnabled =
    String(process.env.AUTO_EMAIL_TECHNICIAN ?? 'true').toLowerCase() !== 'false';
  return {
    autoEmailEnabled,
    smtpConfigured: cfg.configured,
    smtpHost: cfg.configured ? cfg.host : null,
    technicianEmail: process.env.DEFAULT_TECHNICIAN_EMAIL || 'tech01@grobot.retail',
    technicianName: process.env.DEFAULT_TECHNICIAN_NAME || 'Karthik Rao (Tech-01)',
  };
}

/**
 * Sends an automated repair email to the assigned technician when equipment needs attention.
 * Never throws; returns a status object describing whether the email was sent, skipped, or failed.
 */
export async function sendTechnicianFaultEmail(ticket, options = {}) {
  const { trigger = 'auto', force = false } = options;
  if (!ticket || !ticket.ticket_id) {
    return { sent: false, skipped: true, reason: 'Missing ticket_id' };
  }

  const autoEmailEnabled =
    String(process.env.AUTO_EMAIL_TECHNICIAN ?? 'true').toLowerCase() !== 'false';
  if (!autoEmailEnabled && !force) {
    return { sent: false, skipped: true, reason: 'AUTO_EMAIL_TECHNICIAN disabled' };
  }

  if (!force && (await hasAlreadyEmailed(ticket.ticket_id))) {
    return { sent: false, skipped: true, alreadySent: true, ticket_id: ticket.ticket_id };
  }

  const cfg = getSmtpConfig();
  const recipient = (
    ticket.technician_email ||
    process.env.DEFAULT_TECHNICIAN_EMAIL ||
    ''
  ).trim();
  const techName =
    ticket.assigned_to ||
    process.env.DEFAULT_TECHNICIAN_NAME ||
    'GROBOT Technician';

  if (!recipient || isPlaceholder(recipient)) {
    return { sent: false, skipped: true, reason: 'Technician email not configured' };
  }

  if (!cfg.configured) {
    return {
      sent: false,
      skipped: true,
      pendingConfig: true,
      recipient,
      ticket_id: ticket.ticket_id,
      reason: 'SMTP credentials not configured in backend .env',
    };
  }

  const transporter = getTransporter();
  const unitName = ticket.formal_unit_name || ticket.device_id || 'Store Monitoring Unit';
  const area = ticket.formal_area || 'Store Floor';
  const shopName = ticket.shop_name || ticket.shop_id || 'GROBOT Store';
  const severity = ticket.severity || 'High';
  const reportedAt = ticket.reported_at || new Date().toISOString();

  const subject = `[GROBOT Maintenance] ${severity} Priority: ${unitName} (${shopName})`;
  const text = [
    `Hello ${techName},`,
    '',
    `An equipment service request (${trigger === 'manual' ? 'Manual Request' : 'Automatic Fault Alert'}) requires technician attention:`,
    '',
    `- Ticket ID: ${ticket.ticket_id}`,
    `- Store: ${shopName} (${ticket.shop_id || 'N/A'})`,
    `- Area: ${area}`,
    `- Equipment: ${unitName}`,
    `- Issue: ${ticket.title || 'Equipment requires inspection'}`,
    `- Details: ${ticket.description || 'Please inspect and verify equipment health.'}`,
    `- Severity: ${severity}`,
    `- Status: ${ticket.status || 'Open'}`,
    `- Reported At: ${reportedAt}`,
    '',
    'Please open the GROBOT Technician Portal to run checks and mark this issue verified once resolved.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 600px; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;">
      <div style="background: #14532d; color: #ffffff; padding: 16px 20px;">
        <h2 style="margin: 0; font-size: 18px;">GROBOT Equipment Service Alert</h2>
        <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">
          ${trigger === 'manual' ? 'Shopkeeper Service Request' : 'Automatic Equipment Fault Detection'}
        </p>
      </div>
      <div style="padding: 20px;">
        <p style="margin-top: 0;">Hello <strong>${techName}</strong>,</p>
        <p>Equipment in <strong>${shopName}</strong> needs repair or inspection:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
          <tr><td style="padding: 6px 0; color: #6b7280; width: 130px;">Ticket ID</td><td style="padding: 6px 0; font-weight: 600;">${ticket.ticket_id}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Store</td><td style="padding: 6px 0;">${shopName}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Area</td><td style="padding: 6px 0;">${area}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Equipment</td><td style="padding: 6px 0; font-weight: 600;">${unitName}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Issue</td><td style="padding: 6px 0; color: #b91c1c; font-weight: 600;">${ticket.title || 'Equipment needs attention'}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Severity</td><td style="padding: 6px 0;">${severity}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Reported</td><td style="padding: 6px 0;">${reportedAt}</td></tr>
        </table>
        ${ticket.description ? `<p style="background: #f9fafb; padding: 10px 12px; border-radius: 6px; font-size: 13px;">${ticket.description}</p>` : ''}
        <p style="margin-bottom: 0; font-size: 13px; color: #4b5563;">
          Log in to the GROBOT Technician Portal to review and close this ticket after repair.
        </p>
      </div>
    </div>
  `;

  try {
    const info = await transporter.sendMail({
      from: cfg.from,
      to: recipient,
      subject,
      text,
      html,
    });
    const sentAt = new Date().toISOString();
    await recordEmailLog({
      ticket_id: ticket.ticket_id,
      shop_id: ticket.shop_id,
      recipient,
      trigger,
      status: 'sent',
      message_id: info.messageId || null,
      sent_at: sentAt,
    });
    return {
      sent: true,
      recipient,
      ticket_id: ticket.ticket_id,
      messageId: info.messageId || null,
      sentAt,
    };
  } catch (err) {
    await recordEmailLog({
      ticket_id: ticket.ticket_id,
      shop_id: ticket.shop_id,
      recipient,
      trigger,
      status: 'failed',
      error: err?.message || 'SMTP send failed',
      attempted_at: new Date().toISOString(),
    });
    return {
      sent: false,
      recipient,
      ticket_id: ticket.ticket_id,
      reason: err?.message || 'SMTP send failed',
    };
  }
}
