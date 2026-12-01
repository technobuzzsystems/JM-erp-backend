const express = require('express');
const router = express.Router();
const featureFlagController = require('../controllers/featureFlag.controller');
const { optionalAuthenticate } = require('../middleware/auth');

router.get('/enabled', optionalAuthenticate, featureFlagController.getEnabled);

module.exports = router;
