'use strict';

const express = require('express');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { authRateLimiter } = require('../middleware/rateLimit.middleware');
const {
  registerSchema,
  loginSchema,
  linkWalletSchema,
} = require('../validators/auth.validator');

const router = express.Router();

router.post('/register', authRateLimiter, validate(registerSchema), authController.register);
router.post('/login', authRateLimiter, validate(loginSchema), authController.login);
router.get('/me', authenticate, authController.me);
router.post('/wallet/challenge', authenticate, authController.requestWalletChallenge);
router.post('/wallet', authenticate, validate(linkWalletSchema), authController.linkWallet);

module.exports = router;
