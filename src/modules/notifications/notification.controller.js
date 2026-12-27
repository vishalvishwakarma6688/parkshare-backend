const notificationService = require('./notification.service');
const { asyncHandler, sendSuccess, sendResponse } = require('../../utils');
const { HTTP_STATUS } = require('../../constants');

const listNotifications = asyncHandler(async (req, res) => {
  const { items, pagination, unreadCount } = await notificationService.listNotifications(req.user.id, req.query);
  return sendResponse(res, {
    statusCode: HTTP_STATUS.OK,
    success: true,
    message: 'Notifications fetched',
    data: items,
    meta: { pagination, unreadCount },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markAsRead(req.user.id, req.params.id);
  return sendSuccess(res, notification, 'Notification marked as read');
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllAsRead(req.user.id);
  return sendSuccess(res, result, 'All notifications marked as read');
});

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
};
