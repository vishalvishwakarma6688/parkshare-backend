const { logger } = require('./logger');

let ioInstance = null;

const setIo = (io) => {
  ioInstance = io;
};

const getIo = () => ioInstance;

const emitToUser = (userId, event, payload) => {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
  logger.debug(`WS emit -> room=user:${userId} event=${event}`);
};

const emitToBooking = (bookingId, event, payload) => {
  if (!ioInstance || !bookingId) return;
  ioInstance.to(`booking:${bookingId}`).emit(event, payload);
  logger.debug(`WS emit -> room=booking:${bookingId} event=${event}`);
};

const emitToAdmins = (event, payload) => {
  if (!ioInstance) return;
  ioInstance.to('admins').emit(event, payload);
  logger.debug(`WS emit -> room=admins event=${event}`);
};

module.exports = {
  setIo,
  getIo,
  emitToUser,
  emitToBooking,
  emitToAdmins,
};
