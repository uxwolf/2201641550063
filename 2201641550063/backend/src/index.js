import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { nanoid } from 'nanoid';
import Joi from 'joi';
import geoip from 'geoip-lite';
import createLogger from '../../Logging Middleware/index.js';

const app = express();
app.use(express.json());
app.use(cors());
app.use(helmet());

const log = createLogger({
  email: process.env.AFFORDMED_EMAIL || '',
  name: process.env.AFFORDMED_NAME || '',
  rollNo: process.env.AFFORDMED_ROLLNO || '',
  accessCode: process.env.AFFORDMED_ACCESS_CODE || '',
  clientID: process.env.AFFORDMED_CLIENT_ID || '',
  clientSecret: process.env.AFFORDMED_CLIENT_SECRET || ''
});

const PORT = process.env.PORT || 4000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

const urls = new Map();

const shortcodeSchema = Joi.string().alphanum().min(4).max(12);
const urlSchema = Joi.string().custom((value, helpers) => {
  if (typeof value !== 'string') return helpers.error('any.invalid');
  const trimmed = value.trim();
  if (!trimmed) return helpers.error('any.invalid');
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    new URL(normalized);
    return normalized;
  } catch {
    return helpers.error('any.invalid');
  }
});
const postSchema = Joi.object({
  url: urlSchema.required(),
  validity: Joi.number().integer().min(1).max(7 * 24 * 60).optional(),
  shortcode: shortcodeSchema.optional()
});

function computeExpiry(validityMinutes) {
  const minutes = validityMinutes ?? 30;
  return new Date(Date.now() + minutes * 60 * 1000);
}

function generateUniqueShortcode() {
  let attempt = 0;
  while (attempt < 5) {
    const code = nanoid(7).replace(/[^a-zA-Z0-9]/g, '');
    if (!urls.has(code)) return code;
    attempt += 1;
  }
  const fallback = (Date.now().toString(36) + Math.random().toString(36)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  if (!urls.has(fallback)) return fallback;
  let i = 0;
  while (urls.has(`${fallback}${i}`)) i += 1;
  return `${fallback}${i}`.slice(0, 12);
}

function getCoarseGeo(ip) {
  try {
    const lookup = geoip.lookup(ip);
    if (!lookup) return null;
    const { country, region, city } = lookup;
    return { country, region, city };
  } catch {
    return null;
  }
}

app.post('/shortUrls', async (req, res) => {
  const { error, value } = postSchema.validate(req.body || {});
  if (error) {
    await log('backend','warn','controller',`Invalid POST /shortUrls: ${error.message}`);
    return res.status(400).json({ error: 'Invalid request', details: error.message });
  }
  let { url, validity, shortcode } = value;

  if (shortcode) {
    if (urls.has(shortcode)) {
      await log('backend','warn','repository',`Collision for requested shortcode: ${shortcode}`);
      return res.status(409).json({ error: 'Shortcode already exists' });
    }
  } else {
    shortcode = generateUniqueShortcode();
  }

  const createdAt = new Date();
  const expiry = computeExpiry(validity);

  urls.set(shortcode, { originalUrl: url, createdAt, expiry, clicks: [] });
  await log('backend','info','service',`Created shortcode ${shortcode} for ${url}`);

  return res.status(201).json({ shortLink: `${BASE_URL}/${shortcode}`, expiry: expiry.toISOString() });
});

app.get('/shortUrls/:shortcode', async (req, res) => {
  const { shortcode } = req.params;
  const { error } = shortcodeSchema.validate(shortcode);
  if (error) {
    await log('backend','warn','controller','Invalid shortcode param');
    return res.status(400).json({ error: 'Invalid shortcode' });
  }
  const record = urls.get(shortcode);
  if (!record) {
    await log('backend','info','repository',`Stats requested for missing shortcode ${shortcode}`);
    return res.status(404).json({ error: 'Shortcode not found' });
  }

  const { originalUrl, createdAt, expiry, clicks } = record;
  const totalClicks = clicks.length;
  return res.json({ shortcode, originalUrl, createdAt, expiry, totalClicks, clicks });
});

app.get('/:shortcode', async (req, res) => {
  const { shortcode } = req.params;
  const { error } = shortcodeSchema.validate(shortcode);
  if (error) {
    await log('backend','warn','route','Invalid shortcode param');
    return res.status(400).json({ error: 'Invalid shortcode' });
  }
  const record = urls.get(shortcode);
  if (!record) {
    await log('backend','info','repository',`Shortcode not found ${shortcode}`);
    return res.status(404).json({ error: 'Shortcode not found' });
  }

  if (new Date() > record.expiry) {
    await log('backend','info','domain',`Expired shortcode ${shortcode}`);
    return res.status(410).json({ error: 'Shortcode expired' });
  }

  const referrer = req.get('referer') || null;
  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0].trim() || req.socket.remoteAddress || '';
  const geo = getCoarseGeo(ip);
  record.clicks.push({ timestamp: new Date().toISOString(), referrer, geo });
  await log('backend','info','handler',`Redirecting ${shortcode} -> ${record.originalUrl}`);
  return res.redirect(record.originalUrl);
});

app.use((err, _req, res, _next) => {
  log('backend','error','handler',`Unhandled error: ${err?.message || err}`);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, async () => {
  await log('backend','info','service',`Server listening on ${PORT}`);
});
