const xss = require('xss');

// Strips HTML/script tags from user-supplied free-text fields before they're stored.
// This is defense-in-depth alongside the frontend's display-time escaping (UI.esc) -
// even if a request bypasses the browser entirely (e.g. a direct API call), stored
// data stays safe to render anywhere in the app.
function clean(value) {
  if (value === null || value === undefined) return value;
  return xss(String(value), { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] });
}

// Sanitizes a whitelist of fields on a request body object, in place, and returns it.
function cleanFields(obj, fields) {
  for (const f of fields) {
    if (obj[f] !== undefined) obj[f] = clean(obj[f]);
  }
  return obj;
}

module.exports = { clean, cleanFields };
