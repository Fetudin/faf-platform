const prisma = require('../../utils/prisma');
const { sendMail } = require('./mailer');

// Sends queued jobs. Each job is claimed first so two workers never send the same email.
async function processJobs(limit = 20) {
  const due = await prisma.job.findMany({ where: { status: 'PENDING', runAt: { lte: new Date() } }, orderBy: { runAt: 'asc' }, take: limit });
  let done = 0; let failed = 0;
  for (const j of due) {
    const claim = await prisma.job.updateMany({ where: { id: j.id, status: 'PENDING' }, data: { status: 'RUNNING', attempts: { increment: 1 } } });
    if (claim.count !== 1) continue;
    try {
      if (j.type === 'EMAIL') await sendMail(j.payload);
      else throw new Error(`Unknown job type ${j.type}`);
      await prisma.job.update({ where: { id: j.id }, data: { status: 'DONE', lastError: null } });
      done += 1;
    } catch (e) {
      const attempts = j.attempts + 1;
      await prisma.job.update({ where: { id: j.id }, data: { status: attempts >= 3 ? 'FAILED' : 'PENDING', runAt: new Date(Date.now() + attempts * 5 * 60000), lastError: String(e.message).slice(0, 500) } });
      failed += 1;
    }
  }
  return { checked: due.length, sent: done, failed };
}
module.exports = { processJobs };