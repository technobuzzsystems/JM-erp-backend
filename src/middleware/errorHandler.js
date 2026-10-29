const { HttpError } = require('../utils/errors');
const fs = require('fs');
const path = require('path');

function errorHandler(err, req, res, next) {
  // Log the error stack in development or for server errors
  if (!err.status || err.status === 500) {
    console.error(`[Error] ${err.message}`, err.stack);
    fs.appendFileSync(path.join(__dirname, '../../error.log'), `[${new Date().toISOString()}] ${err.message}\n${err.stack}\n`);
  }

  // Handle Sequelize Unique Constraint errors
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      error: 'A duplicate record already exists.',
      details: err.errors ? err.errors.map(e => e.message) : undefined
    });
  }

  // Handle custom HttpError
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }

  // Fallback
  const status = err.status || 400;
  const message = err.message || 'An unexpected error occurred.';
  res.status(status).json({ error: message });
}

module.exports = errorHandler;
