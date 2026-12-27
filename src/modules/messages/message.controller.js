const messageService = require('./message.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const listMessages = asyncHandler(async (req, res) => {
  const messages = await messageService.listMessages(req.params.id, req.user.id);
  return sendSuccess(res, messages, 'Messages fetched');
});

const sendMessage = asyncHandler(async (req, res) => {
  const message = await messageService.sendMessage(req.params.id, req.user.id, req.body.body);
  return sendCreated(res, message, 'Message sent');
});

const markRead = asyncHandler(async (req, res) => {
  const result = await messageService.markMessagesRead(req.params.id, req.user.id);
  return sendSuccess(res, result, 'Messages marked as read');
});

const getUnread = asyncHandler(async (req, res) => {
  const result = await messageService.getUnreadCount(req.params.id, req.user.id);
  return sendSuccess(res, result, 'Unread count fetched');
});

module.exports = { listMessages, sendMessage, markRead, getUnread };
