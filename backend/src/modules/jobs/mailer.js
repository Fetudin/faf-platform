const nodemailer = require('nodemailer');

let tx = null;
const live = () => !!process.env.SMTP_HOST;

// Without SMTP_HOST the email is printed in the backend window (development). In production it fails so the job is retried.
async function sendMail({ to, subject, text }) {
  if (!live()) {
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP is not configured');
    console.log(`\n[EMAIL console mode] to: ${to}\nsubject: ${subject}\n${text}\n`);
    return;
  }
  if (!tx) {
    const port = Number(process.env.SMTP_PORT || 587);
    tx = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  await tx.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
}
module.exports = { sendMail };