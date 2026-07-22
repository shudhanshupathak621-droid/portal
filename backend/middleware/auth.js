const jwt = require('jsonwebtoken');

// Verifies JWT and attaches decoded user { id, role, fullName } to req.user
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  // Prefer the Authorization header; fall back to ?token= for <iframe>/<img> file previews,
  // which cannot attach custom headers.
  const token = header.startsWith('Bearer ') ? header.slice(7) : (req.query.token || null);

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication token missing.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, role, fullName, email }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

// Restricts route to specific roles. Usage: authorize('admin', 'operations')
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
