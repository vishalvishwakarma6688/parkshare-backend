const couponService = require('./coupon.service');
const { asyncHandler, sendCreated, sendSuccess } = require('../../utils');

const listActive = asyncHandler(async (_req, res) => {
  const coupons = await couponService.listActiveCoupons();
  return sendSuccess(res, coupons, 'Active coupons fetched');
});

const validateCode = asyncHandler(async (req, res) => {
  const result = await couponService.previewCoupon(req.user.id, req.body);
  return sendSuccess(res, result, 'Coupon applied successfully');
});

const adminList = asyncHandler(async (_req, res) => {
  const coupons = await couponService.listAllCoupons();
  return sendSuccess(res, coupons, 'Coupons fetched');
});

const adminCreate = asyncHandler(async (req, res) => {
  const coupon = await couponService.createCoupon(req.user.id, req.body, req.ip);
  return sendCreated(res, coupon, 'Coupon created');
});

const adminUpdate = asyncHandler(async (req, res) => {
  const coupon = await couponService.updateCoupon(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, coupon, 'Coupon updated');
});

const adminDelete = asyncHandler(async (req, res) => {
  const result = await couponService.deleteCoupon(req.params.id, req.user.id, req.ip);
  return sendSuccess(res, result, 'Coupon deleted');
});

module.exports = {
  listActive,
  validateCode,
  adminList,
  adminCreate,
  adminUpdate,
  adminDelete,
};
