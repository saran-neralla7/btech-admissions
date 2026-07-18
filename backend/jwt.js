const crypto = require('crypto');

const SECRET = process.env.JWT_SECRET || 'gvp-admissions-secure-jwt-secret-key-2026';

function base64url(source) {
  return Buffer.from(source).toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64urlDecode(base64urlStr) {
  let base64 = base64urlStr.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

function signToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64url(JSON.stringify(header));
  
  // Set default expiration to 4 hours if not specified
  const now = Date.now();
  const claims = {
    ...payload,
    iat: now,
    exp: payload.exp || (now + (4 * 60 * 60 * 1000))
  };
  const encodedPayload = base64url(JSON.stringify(claims));
  
  const signatureInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.createHmac('sha256', SECRET)
    .update(signatureInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signatureInput}.${signature}`;
}

function verifyToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    
    const [header, payload, signature] = parts;
    const signatureInput = `${header}.${payload}`;
    const expectedSignature = crypto.createHmac('sha256', SECRET)
      .update(signatureInput)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    if (signature !== expectedSignature) return null;

    const decodedPayload = JSON.parse(base64urlDecode(payload));
    
    // Check expiration
    if (decodedPayload.exp && Date.now() > decodedPayload.exp) {
      return null;
    }
    
    return decodedPayload;
  } catch (e) {
    return null;
  }
}

module.exports = {
  signToken,
  verifyToken
};
