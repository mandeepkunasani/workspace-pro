const nodemailer = require('nodemailer');
const env = require('../config/env');

// With SMTP configured, mail is delivered. Otherwise (local dev) messages are printed to the
// server console so verification/reset links can still be followed. Tests capture via `outbox`.
const transport = env.SMTP_HOST
  ? nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined })
  : nodemailer.createTransport({ jsonTransport: true });

const outbox = [];

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const layout = (title, body, cta) => `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Inter,Segoe UI,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table width="520" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;padding:36px">
<tr><td style="font-weight:700;font-size:18px;color:#4f46e5">WorkSpace Pro</td></tr>
<tr><td style="padding-top:20px;font-size:20px;font-weight:600;color:#111827">${escapeHtml(title)}</td></tr>
<tr><td style="padding-top:12px;font-size:15px;line-height:1.6;color:#374151">${body}</td></tr>
${cta ? `<tr><td style="padding-top:24px"><a href="${cta.url}" style="background:#4f46e5;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(cta.label)}</a></td></tr>
<tr><td style="padding-top:20px;font-size:12px;color:#6b7280">Or paste this link into your browser:<br>${cta.url}</td></tr>` : ''}
</table></td></tr></table></body></html>`;

const send = async ({ to, subject, title, body, cta }) => {
  const message = { from: env.EMAIL_FROM, to, subject, html: layout(title || subject, body, cta), text: `${title || subject}\n\n${body.replace(/<[^>]+>/g, '')}${cta ? `\n\n${cta.label}: ${cta.url}` : ''}` };
  if (env.isTest) { outbox.push({ ...message, cta }); return; }
  try {
    await transport.sendMail(message);
    if (!env.SMTP_HOST) console.log(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${subject}${cta ? `\n[email:dev] ${cta.label}: ${cta.url}` : ''}\n`);
  } catch (e) {
    console.error('[email] send failed:', e.message);
  }
};

module.exports = {
  outbox,
  escapeHtml,
  sendVerification: (user, token) => send({
    to: user.email, subject: 'Verify your email address', title: `Welcome, ${user.name}!`,
    body: 'Confirm your email address to finish setting up your WorkSpace Pro account. This link expires in 24 hours.',
    cta: { label: 'Verify email', url: `${env.CLIENT_URL}/verify-email?token=${token}` },
  }),
  sendPasswordReset: (user, token) => send({
    to: user.email, subject: 'Reset your password', title: 'Password reset requested',
    body: 'Someone (hopefully you) asked to reset your password. This link expires in 1 hour. If this wasn\'t you, ignore this email.',
    cta: { label: 'Reset password', url: `${env.CLIENT_URL}/reset-password?token=${token}` },
  }),
  sendInvitation: (email, { workspaceName, inviterName, role, token }) => send({
    to: email, subject: `${inviterName} invited you to ${workspaceName}`, title: `Join ${workspaceName} on WorkSpace Pro`,
    body: `${escapeHtml(inviterName)} invited you to collaborate as <b>${role.toLowerCase()}</b>. The invitation expires in 7 days.`,
    cta: { label: 'View invitation', url: `${env.CLIENT_URL}/invitations/${token}` },
  }),
  sendPaymentFailed: (user, planName) => send({
    to: user.email, subject: 'Payment failed for your subscription', title: 'We couldn\'t process your payment',
    body: `The latest charge for your <b>${escapeHtml(planName)}</b> plan failed. Razorpay will retry automatically; please make sure your payment method is valid to avoid interruption.`,
    cta: { label: 'Manage billing', url: `${env.CLIENT_URL}/billing` },
  }),
};
