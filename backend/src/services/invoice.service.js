const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const env = require('../config/env');
const prisma = require('../config/prisma');

const nextInvoiceNumber = () => {
  const d = new Date();
  return `WSP-${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
};

// Idempotent: one invoice per captured transaction
const createForTransaction = async (tx, subscription, plan, client = prisma) => {
  const existing = await client.invoice.findUnique({ where: { transactionId: tx.id } });
  if (existing) return existing;
  try {
    return await client.invoice.create({
      data: {
        number: nextInvoiceNumber(), userId: tx.userId, subscriptionId: subscription?.id, transactionId: tx.id,
        planName: plan.name, billingCycle: subscription?.billingCycle || 'MONTHLY', amount: tx.amount, currency: tx.currency,
        periodStart: subscription?.currentPeriodStart, periodEnd: subscription?.currentPeriodEnd,
      },
    });
  } catch (e) {
    if (e.code === 'P2002') return client.invoice.findUnique({ where: { transactionId: tx.id } });
    throw e;
  }
};

const money = (paise, currency = 'INR') => `${currency === 'INR' ? 'Rs. ' : `${currency} `}${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—');

const renderPdf = (invoice, user, stream) => {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(stream);
  const indigo = '#4f46e5';
  const gray = '#6b7280';

  doc.fillColor(indigo).fontSize(22).font('Helvetica-Bold').text(env.COMPANY_NAME, 50, 50);
  doc.fillColor(gray).fontSize(9).font('Helvetica').text(env.COMPANY_ADDRESS, 50, 78);
  if (env.COMPANY_GSTIN) doc.text(`GSTIN: ${env.COMPANY_GSTIN}`);

  doc.fillColor('#111827').fontSize(20).font('Helvetica-Bold').text('INVOICE', 350, 50, { width: 195, align: 'right' });
  doc.fontSize(9).font('Helvetica').fillColor(gray)
    .text(`Invoice no: ${invoice.number}`, 350, 78, { width: 195, align: 'right' })
    .text(`Issued: ${fmtDate(invoice.issuedAt)}`, { width: 195, align: 'right' })
    .text(`Status: ${invoice.status}`, { width: 195, align: 'right' });

  doc.moveTo(50, 130).lineTo(545, 130).strokeColor('#e5e7eb').stroke();
  doc.fillColor(gray).fontSize(9).text('BILLED TO', 50, 145);
  doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text(user.name, 50, 160);
  doc.font('Helvetica').fontSize(10).text(user.email);

  const top = 220;
  doc.rect(50, top, 495, 24).fill('#f3f4f6');
  doc.fillColor('#374151').fontSize(9).font('Helvetica-Bold')
    .text('DESCRIPTION', 60, top + 8).text('PERIOD', 280, top + 8).text('AMOUNT', 445, top + 8, { width: 90, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor('#111827')
    .text(`${invoice.planName} plan — ${invoice.billingCycle === 'YEARLY' ? 'Yearly' : 'Monthly'} subscription`, 60, top + 36, { width: 210 })
    .text(`${fmtDate(invoice.periodStart)} – ${fmtDate(invoice.periodEnd)}`, 280, top + 36, { width: 160 })
    .text(money(invoice.amount, invoice.currency), 445, top + 36, { width: 90, align: 'right' });

  doc.moveTo(300, top + 80).lineTo(545, top + 80).strokeColor('#e5e7eb').stroke();
  doc.font('Helvetica-Bold').fontSize(12).text('Total paid', 300, top + 92).text(money(invoice.amount, invoice.currency), 445, top + 92, { width: 90, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor(gray).text('Amounts are inclusive of applicable taxes. Payment processed securely by Razorpay.', 50, top + 140, { width: 495 });
  doc.fontSize(8).text('This is a computer-generated invoice and does not require a signature.', 50, 760, { width: 495, align: 'center' });
  doc.end();
};

module.exports = { createForTransaction, renderPdf, nextInvoiceNumber };
