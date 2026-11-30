'use strict';

const notificationService = require('../services/notification.service');
const ApiResponse = require('../utils/ApiResponse');

async function list(req, res, next) {
  try {
    const { notifications, unreadCount, pagination } = await notificationService.listNotifications({
      userId: req.user.id,
      ...req.query,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Notifications retrieved',
      data: { notifications, unreadCount },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const notification = await notificationService.markAsRead({
      userId: req.user.id,
      notificationId: req.params.id,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Notification marked as read',
      data: { notification },
    });
  } catch (err) {
    return next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    const result = await notificationService.markAllAsRead({
      userId: req.user.id,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'All notifications marked as read',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  markRead,
  markAllRead,
};
