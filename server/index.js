import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resend } from 'resend';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '.env');

const MAX_BODY_BYTES = 16 * 1024; // 16 KB max for contact form JSON
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_REQUESTS = 5;
const MAX_RATE_LIMIT_ENTRIES = 10000;
const rateLimitStore = new Map();

function loadLocalEnv() {
  if (!fs.existsSync(ENV_PATH)) return;
  const content = fs.readFileSync(ENV_PATH, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripLineBreaks(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);

  if (!entry || now > entry.resetAt) {
    if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
      for (const [key, val] of rateLimitStore.entries()) {
        if (now > val.resetAt) rateLimitStore.delete(key);
      }
      if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        rateLimitStore.clear();
      }
    }
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('INVALID_JSON'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}

function getAllowedOrigins() {
  return (process.env.ALLOWED_ORIGIN || '*')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Cache-Control', 'no-store');
}

function applyCorsHeaders(req, res) {
  const allowedOrigins = getAllowedOrigins();
  const requestOrigin = req.headers.origin;

  if (allowedOrigins.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  } else {
    return false;
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

async function handleContact(req, res, corsAllowed) {
  const allowedOrigins = getAllowedOrigins();
  if (!allowedOrigins.includes('*') && req.headers.origin && !corsAllowed) {
    sendJson(res, 403, { error: 'Origin not allowed.' });
    return;
  }

  const contentType = req.headers['content-type'] || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    sendJson(res, 415, { error: 'Content-Type must be application/json.' });
    return;
  }

  const clientIp = getClientIp(req);
  const rateLimit = checkRateLimit(clientIp);
  if (!rateLimit.allowed) {
    sendJson(
      res,
      429,
      { error: 'Too many requests. Please try again later.' },
      { 'Retry-After': String(rateLimit.retryAfterSeconds) }
    );
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('RESEND_API_KEY is not configured.');
    sendJson(res, 500, { error: 'Email service is not configured.' });
    return;
  }

  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (err) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request body too large.' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  // Optional honeypot check for automated bots
  if (payload.website) {
    sendJson(res, 400, { error: 'Invalid submission.' });
    return;
  }

  const cleanName = stripLineBreaks(payload.name ?? '').slice(0, 120);
  const cleanEmail = stripLineBreaks(payload.email ?? '').slice(0, 254);
  const cleanBusiness = stripLineBreaks(payload.businessName ?? '').slice(0, 150);
  const cleanPhone = stripLineBreaks(payload.phone ?? '').slice(0, 30);
  const cleanService = stripLineBreaks(payload.service ?? '').slice(0, 100);
  const cleanBudget = stripLineBreaks(payload.budget ?? '').slice(0, 100);
  const cleanDetails = String(payload.details ?? '').trim().slice(0, 3000);

  if (!cleanName || !cleanEmail) {
    sendJson(res, 400, { error: 'Name and email are required.' });
    return;
  }

  if (!/^[^\s@<>()[\]\\,;:"']+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    sendJson(res, 400, { error: 'Please provide a valid email address.' });
    return;
  }

  const formattedDetails = cleanDetails
    ? escapeHtml(cleanDetails).replace(/\r?\n/g, '<br />')
    : 'No details provided.';

  const htmlContent = `
    <h2>New Contact Inquiry from INFOB</h2>
    <p><strong>Name:</strong> ${escapeHtml(cleanName)}</p>
    <p><strong>Email:</strong> ${escapeHtml(cleanEmail)}</p>
    <p><strong>Phone/WhatsApp:</strong> ${cleanPhone ? escapeHtml(cleanPhone) : 'Not provided'}</p>
    <p><strong>Business Name:</strong> ${cleanBusiness ? escapeHtml(cleanBusiness) : 'Not provided'}</p>
    <p><strong>Service Requested:</strong> ${cleanService ? escapeHtml(cleanService) : 'Not specified'}</p>
    <p><strong>Budget Range:</strong> ${cleanBudget ? escapeHtml(cleanBudget) : 'Not specified'}</p>
    <h3>Project Details:</h3>
    <p>${formattedDetails}</p>
  `;

  const fromAddress =
    process.env.RESEND_FROM_EMAIL || 'INFOB Contact Form <onboarding@resend.dev>';
  const toAddresses = process.env.RESEND_TO_EMAIL
    ? process.env.RESEND_TO_EMAIL.split(',').map((addr) => addr.trim()).filter(Boolean)
    : ['mohammedsahal1243@gmail.com'];

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: toAddresses,
      subject: `New Project Inquiry from ${cleanName}`,
      html: htmlContent,
      replyTo: cleanEmail,
    });

    if (error) {
      console.error('Resend API Error:', error);
      sendJson(res, 400, { error: error.message || 'Failed to send email.' });
      return;
    }

    sendJson(res, 200, {
      success: true,
      message: 'Message sent successfully.',
      id: data?.id,
    });
  } catch (error) {
    console.error('Server Error:', error);
    sendJson(res, 500, { error: 'Internal Server Error' });
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT) || 3001;

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res);
  const corsAllowed = applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    if (!getAllowedOrigins().includes('*') && req.headers.origin && !corsAllowed) {
      res.writeHead(403);
      res.end();
      return;
    }
    res.writeHead(204);
    res.end();
    return;
  }

  let reqUrl;
  try {
    reqUrl = new URL(req.url || '/', 'http://localhost');
  } catch {
    sendJson(res, 400, { error: 'Invalid request URL.' });
    return;
  }

  if (reqUrl.pathname === '/' || reqUrl.pathname === '/health') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    sendJson(res, 200, { ok: true, service: 'infob-contact-server' });
    return;
  }

  if (reqUrl.pathname === '/api/contact') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    await handleContact(req, res, corsAllowed);
    return;
  }

  sendJson(res, 404, { error: 'Not Found' });
});

server.requestTimeout = 10000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`INFOB Contact Server listening on http://0.0.0.0:${PORT}`);
});
