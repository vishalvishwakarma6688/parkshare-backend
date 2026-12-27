const { prisma } = require('../../config');
const { sanitizeUser } = require('../../helpers');
const { notFound, badRequest } = require('../../utils');

const createAccount = async (payload) => prisma.corporateAccount.create({ data: payload });

const listAccounts = async () =>
  prisma.corporateAccount.findMany({
    include: { _count: { select: { members: true } } },
    orderBy: { createdAt: 'desc' },
  });

const getAccount = async (id) => {
  const account = await prisma.corporateAccount.findUnique({
    where: { id },
    include: { members: { include: { user: true } } },
  });
  if (!account) throw notFound('Corporate account not found');
  return {
    ...account,
    members: account.members.map((m) => ({ ...m, user: sanitizeUser(m.user) })),
  };
};

const addMember = async (corporateAccountId, { userId, employeeCode = null, role = 'EMPLOYEE' }) => {
  const account = await prisma.corporateAccount.findUnique({
    where: { id: corporateAccountId },
    include: { _count: { select: { members: true } } },
  });
  if (!account) throw notFound('Corporate account not found');
  if (account._count.members >= account.monthlySeats) {
    throw badRequest('Corporate seat limit reached. Upgrade monthly seats first.');
  }

  return prisma.corporateMember.upsert({
    where: { corporateAccountId_userId: { corporateAccountId, userId } },
    update: { employeeCode, role },
    create: { corporateAccountId, userId, employeeCode, role },
  });
};

module.exports = { createAccount, listAccounts, getAccount, addMember };
