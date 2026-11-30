'use strict';

const express = require('express');
const { z } = require('zod');
const notificationController = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const listNotificationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    unreadOnly: z
      .preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
        z.enum(['true', 'false']).optional()
      )
      .optional(),
  }),
});

const notificationIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid notification ID'),
  }),
});

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listNotificationsSchema), notificationController.list);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:id/read', validate(notificationIdParamSchema), notificationController.markRead);

module.exports = router;
