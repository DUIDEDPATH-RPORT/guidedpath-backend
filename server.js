require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
app.use(express.json());
app.use(cors({ origin: '*' }));

const CLIENT_ID = process.env.QB_CLIENT_ID;
const CLIENT_SECRET = process.env.QB_CLIENT_SECRET;
const REDIRECT_URI = process.env.QB_REDIRECT_URI || 'https://guidedpath-backend-production.up.railway.app/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://guidedpath.report';

const tokenStore = {};

app.get('/auth', (req, res) => {
  const state = Math.random().toString(36).substring(2);
  const scope = 'com.intuit.quickbooks.accounting';
  const url = `https://appcenter.intuit.com/connect/oauth2?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=${scope}&state=${state}`;
  res.redirect(url);
});

app.get('/callback', async (req, res) => {
  const { code, realmId } = req.query;
  if (!code || !realmId) return res.status(400).send('Missing code or realmId');
  try {
    const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
    const tokenRes = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
      method: 'POST',
      headers: { 'Authorization': `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
      body: `grant_type=authorization_code&code=${code}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}`
    });
    const tokens = await tokenRes.json();
    if (!tokens.access_token) return res.status(400).json({ error: 'Token exchange failed', details: tokens });
    const sessionId = Math.random().toString(36).substring(2);
    tokenStore[sessionId] = { ...tokens, realmId, createdAt: Date.now() };
    res.redirect(`${FRONTEND_URL}?session=${sessionId}&company=${realmId}`);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function getValidToken(sessionId) {
  const session = tokenStore[sessionId];
  if (!session) throw new Error('Session not found — please reconnect QuickBooks');
  const expiresAt = session.createdAt + (session.expires_in * 1000);
  if (Date.now() < expiresAt - 60000) return session.access_token;
  const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
  const refreshRes = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
    method: 'POST',
    headers: { 'Authorization': `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${session.refresh_token}`
  });
  const newTokens = await refreshRes.json();
  tokenStore[sessionId] = { ...session, ...newTokens, createdAt: Date.now() };
  return newTokens.access_token;
}

function getBaseUrl(realmId) {
  return `https://quickbooks.api.intuit.com/v3/company/${realmId}`;
}

// Company info
app.get('/company', async (req, res) => {
  const { session } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const r = await fetch(`${getBaseUrl(realmId)}/companyinfo/${realmId}?minorversion=65`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });
    const data = await r.json();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// P&L report — by month
app.get('/reports/pl', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || '2024-01-01';
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const url = `${getBaseUrl(realmId)}/reports/ProfitAndLoss?start_date=${startDate}&end_date=${endDate}&summarize_column_by=Month&minorversion=65`;
    const r = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    const data = await r.json();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Balance Sheet
app.get('/reports/balancesheet', async (req, res) => {
  const { session, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const url = `${getBaseUrl(realmId)}/reports/BalanceSheet?end_date=${endDate}&minorversion=65`;
    const r = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    const data = await r.json();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Cash Flow
app.get('/reports/cashflow', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || '2024-01-01';
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const url = `${getBaseUrl(realmId)}/reports/CashFlow?start_date=${startDate}&end_date=${endDate}&minorversion=65`;
    const r = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    const data = await r.json();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Vendor expenses report
app.get('/reports/vendors', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || '2024-01-01';
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const url = `${getBaseUrl(realmId)}/reports/VendorExpenses?start_date=${startDate}&end_date=${endDate}&summarize_column_by=Month&minorversion=65`;
    const r = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    const data = await r.json();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// All reports in one call
app.get('/reports/all', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });
  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || '2024-01-01';
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const base = getBaseUrl(realmId);
    const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' };

    const [plRes, bsRes, cfRes, coRes] = await Promise.all([
      fetch(`${base}/reports/ProfitAndLoss?start_date=${startDate}&end_date=${endDate}&summarize_column_by=Month&minorversion=65`, { headers }),
      fetch(`${base}/reports/BalanceSheet?end_date=${endDate}&minorversion=65`, { headers }),
      fetch(`${base}/reports/CashFlow?start_date=${startDate}&end_date=${endDate}&minorversion=65`, { headers }),
      fetch(`${base}/companyinfo/${realmId}?minorversion=65`, { headers }),
    ]);

    const [pl, bs, cf, company] = await Promise.all([plRes.json(), bsRes.json(), cfRes.json(), coRes.json()]);
    res.json({ pl, bs, cf, company });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/', (req, res) => res.json({ status: 'GuidedPath API running', version: '2.0' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`GuidedPath API running on port ${PORT}`));
