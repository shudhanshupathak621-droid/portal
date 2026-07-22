const multer = require('multer');

// 404 handler - mount after all routes
function notFound(req, res, next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
}

// Global error handler - mount last
function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
  }

  if (err.message && err.message.startsWith('File type not allowed')) {
    return res.status(400).json({ success: false, message: err.message });
  }

  console.error('[ERROR]', err.stack || err.message);

  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: status === 500 ? 'Internal server error.' : err.message
  });
}

module.exports = { notFound, errorHandler };
