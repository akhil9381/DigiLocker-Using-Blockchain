'use strict';

const { Notification } = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/**
 * Persists an in-app notification safely without breaking core workflows on transient errors.
 */
async function createNotification({
  recipientId,
  type,
  title,
  message,
  resourceType = null,
  resourceId = null,
}) {
  if (!recipientId) return null;
  try {
    return await Notification.create({
      recipientId,
      type,
      title,
      message,
      resourceType,
      resourceId,
    });
  } catch (err) {
    logger.error({ err, type, recipientId }, 'Failed to persist notification');
    return null;
  }
}

async function listNotifications({ userId, page = 1, limit = 20, unreadOnly = false }) {
  const filter = { recipientId: userId };
  if (unreadOnly === true || unreadOnly === 'true') {
    filter.read = false;
  }

  const skip = (page - 1) * limit;
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: userId, read: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function markAsRead({ userId, notificationId }) {
  const notification = await Notification.findOne({ _id: notificationId, recipientId: userId });
  if (!notification) {
    throw new ApiError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  }

  if (!notification.read) {
    notification.read = true;
    notification.readAt = new Date();
    await notification.save();
  }

  return notification.toJSON();
}

async function markAllAsRead({ userId }) {
  const result = await Notification.updateMany(
    { recipientId: userId, read: false },
    { $set: { read: true, readAt: new Date() } }
  );

  return { modifiedCount: result.modifiedCount || 0 };
}

module.exports = {
  createNotification,
  listNotifications,
  markAsRead,
  markAllAsRead,
};
