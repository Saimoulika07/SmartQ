import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;
let testTransportFn = null;

export const setEmailTransportForTests = (fn) => {
  testTransportFn = typeof fn === 'function' ? fn : null;
};

export const isEmailConfigured = () => {
  if (testTransportFn) return true;
  return Boolean(env.smtpHost && env.smtpPort && env.smtpUser && env.smtpPass && env.emailFrom);
};

const getTransporter = () => {
  if (cachedTransporter) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return cachedTransporter;
};

export const classifySmtpError = (error) => {
  const code = String(error?.code || '').toUpperCase();
  const responseCode = Number(error?.responseCode || 0);
  const message = String(error?.message || 'Unknown email provider error').slice(0, 400);

  // Permanent errors: invalid recipient, auth config failure, 5xx SMTP permanent codes (except 4xx temp).
  const permanent =
    error?.isPermanent === true ||
    code === 'EAUTH' ||
    code === 'EENVELOPE' ||
    (responseCode >= 500 && responseCode < 600);

  return { permanent, message };
};

export const sendEmail = async ({ to, subject, text, html }) => {
  if (testTransportFn) {
    return testTransportFn({ to, subject, text, html });
  }

  if (!isEmailConfigured()) {
    const err = new Error('SMTP provider is not configured');
    err.code = 'EMAIL_NOT_CONFIGURED';
    err.isPermanent = true;
    throw err;
  }

  const transporter = getTransporter();
  const info = await transporter.sendMail({
    from: env.emailFrom,
    to,
    subject,
    text,
    html,
  });

  return { messageId: info?.messageId || null };
};
