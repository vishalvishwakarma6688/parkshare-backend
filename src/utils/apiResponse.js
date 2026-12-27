const { HTTP_STATUS } = require('../constants/httpStatus');

const sendResponse = (res, { statusCode = HTTP_STATUS.OK, success = true, message = 'Success', data = null, meta = null }) => {
  const payload = {
    success,
    message,
    ...(data !== null && { data }),
    ...(meta !== null && { meta }),
  };
  return res.status(statusCode).json(payload);
};

const sendSuccess = (res, data = null, message = 'Success', meta = null) =>
  sendResponse(res, { statusCode: HTTP_STATUS.OK, success: true, message, data, meta });

const sendCreated = (res, data = null, message = 'Resource created successfully') =>
  sendResponse(res, { statusCode: HTTP_STATUS.CREATED, success: true, message, data });

const sendNoContent = (res) => res.status(HTTP_STATUS.NO_CONTENT).send();

const sendPaginated = (res, items, pagination, message = 'Data fetched successfully') =>
  sendResponse(res, {
    statusCode: HTTP_STATUS.OK,
    success: true,
    message,
    data: items,
    meta: { pagination },
  });

module.exports = {
  sendResponse,
  sendSuccess,
  sendCreated,
  sendNoContent,
  sendPaginated,
};
