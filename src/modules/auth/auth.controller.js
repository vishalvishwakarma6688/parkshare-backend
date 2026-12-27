const authService = require('./auth.service');
const { asyncHandler, sendSuccess } = require('../../utils');

const sendOtp = asyncHandler(async (req, res) => {
  const result = await authService.sendOtp({
    phone: req.body.phone,
    purpose: req.body.purpose,
    ipAddress: req.ip,
  });
  return sendSuccess(res, result, 'OTP sent successfully');
});

const verifyOtp = asyncHandler(async (req, res) => {
  const result = await authService.verifyOtp({
    ...req.body,
    ipAddress: req.ip,
  });
  return sendSuccess(res, result, result.isNewUser ? 'Account created and verified' : 'Login successful');
});

const refresh = asyncHandler(async (req, res) => {
  const tokens = await authService.refreshSession(req.body);
  return sendSuccess(res, tokens, 'Session refreshed successfully');
});

const logout = asyncHandler(async (req, res) => {
  const result = await authService.logout({
    userId: req.user?.id || null,
    refreshToken: req.body.refreshToken,
    allDevices: req.body.allDevices,
  });
  return sendSuccess(res, result, 'Logged out successfully');
});

const changePhone = asyncHandler(async (req, res) => {
  const user = await authService.changePhone({
    userId: req.user.id,
    newPhone: req.body.newPhone,
    otp: req.body.otp,
    ipAddress: req.ip,
  });
  return sendSuccess(res, user, 'Mobile number updated successfully');
});

module.exports = {
  sendOtp,
  verifyOtp,
  refresh,
  logout,
  changePhone,
};
