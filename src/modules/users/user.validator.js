const { z } = require('zod');
const { ROLES, VEHICLE_TYPE, KYC_TYPE } = require('../../constants');

const updateProfileSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().optional(),
    photoUrl: z.string().trim().url().optional(),
    role: z.enum([ROLES.SEEKER, ROLES.HOST, ROLES.BOTH]).optional(),
    language: z.enum(['en', 'hi']).optional(),
    payoutUpi: z.string().trim().min(3).max(100).optional(),
    payoutBank: z.string().trim().min(6).max(200).optional(),
  }),
};

const addVehicleSchema = {
  body: z.object({
    plateNo: z.string().trim().min(4).max(20),
    type: z.enum([
      VEHICLE_TYPE.TWO_WHEELER,
      VEHICLE_TYPE.HATCHBACK,
      VEHICLE_TYPE.SEDAN,
      VEHICLE_TYPE.SUV,
    ]),
    makeModel: z.string().trim().max(100).optional(),
    color: z.string().trim().max(40).optional(),
    rcDocUrl: z.string().trim().url().optional(),
  }),
};

const submitKycSchema = {
  body: z.object({
    type: z.enum([
      KYC_TYPE.AADHAAR,
      KYC_TYPE.PAN,
      KYC_TYPE.DRIVING_LICENCE,
      KYC_TYPE.SELFIE,
      KYC_TYPE.OWNERSHIP_PROOF,
      KYC_TYPE.BANK_PENNY_DROP,
    ]),
    referenceNumber: z.string().trim().min(4).max(120),
    documentUrl: z.string().trim().url().optional(),
  }),
};

const blockUserSchema = {
  body: z.object({
    blockedId: z.string().uuid(),
    reason: z.string().trim().max(300).optional(),
  }),
};

const uuidParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const deviceIdParamSchema = {
  params: z.object({ deviceId: z.string().trim().min(1).max(120) }),
};

module.exports = {
  updateProfileSchema,
  addVehicleSchema,
  submitKycSchema,
  blockUserSchema,
  uuidParamSchema,
  deviceIdParamSchema,
};
