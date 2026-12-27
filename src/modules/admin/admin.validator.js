const { z } = require('zod');
const { DISPUTE_STATUS, USER_STATUS, PAYOUT_STATUS } = require('../../constants');

const listingIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const rejectListingSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    reason: z.string().trim().min(5).max(300),
  }),
};

const rejectKycSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    note: z.string().trim().min(5).max(300),
  }),
};

const resolveDisputeSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum([DISPUTE_STATUS.RESOLVED, DISPUTE_STATUS.REJECTED]),
    resolution: z.string().trim().min(5).max(1000),
    releaseToHost: z.boolean().optional().default(false),
    refundSeeker: z.boolean().optional().default(false),
  }),
};

const processPayoutSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum([PAYOUT_STATUS.PROCESSING, PAYOUT_STATUS.PAID, PAYOUT_STATUS.FAILED]),
    bankRef: z.string().trim().max(120).optional(),
    failureNote: z.string().trim().max(300).optional(),
  }),
};

const updateUserStatusSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum([USER_STATUS.ACTIVE, USER_STATUS.SUSPENDED, USER_STATUS.BANNED]),
    reason: z.string().trim().max(300).optional(),
  }),
};

const updateConfigSchema = {
  params: z.object({ key: z.string().trim().min(2).max(100) }),
  body: z.object({
    value: z.any(),
    description: z.string().trim().max(300).optional(),
    isPublic: z.boolean().optional().default(true),
  }),
};

const updateTicketSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
    adminReply: z.string().trim().min(2).max(2000).optional(),
  }),
};

const moderateReviewSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    action: z.enum(['APPROVE', 'DELETE']),
  }),
};

const createFaqSchema = {
  body: z.object({
    category: z.string().trim().min(2).max(50).default('General'),
    question: z.string().trim().min(5).max(300),
    answer: z.string().trim().min(5).max(2000),
    sortOrder: z.number().int().min(0).default(0),
    isActive: z.boolean().default(true),
  }),
};

const updateClaimSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PAID']),
    adminNote: z.string().trim().max(1000).optional(),
  }),
};

const updateListingStatusSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum(['ACTIVE', 'PAUSED', 'REJECTED']),
    reason: z.string().trim().max(300).optional(),
  }),
};

module.exports = {
  listingIdParamSchema,
  rejectListingSchema,
  rejectKycSchema,
  resolveDisputeSchema,
  processPayoutSchema,
  updateUserStatusSchema,
  updateConfigSchema,
  updateTicketSchema,
  moderateReviewSchema,
  createFaqSchema,
  updateClaimSchema,
  updateListingStatusSchema,
};
