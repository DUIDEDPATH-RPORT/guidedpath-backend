require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
app.use(express.json());
app.use(cors({ origin: '*' }));

const CLIENT_ID = process.env.QB_CLIENT_ID;
const CLIENT_SECRET = process.env.QB_CLIENT_SECRET;
const REDIRECT_URI = process.env.QB_REDIRECT_URI || 'https://guidedpath-api.up.railway.app/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://guidedpath.report';

// Store tokens in memory (use a database for production)
const tokenStore = {};

// Step 1 — redirect user to QuickBooks login
app.get('/auth', (req, res) => {
  const state = Math.random().toString(36).substring(2);
  const scope = 'com.intuit.quickbooks.accounting';
  const url = `https://appcenter.intuit.com/connect/oauth2?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=${scope}&state=${state}`;
  res.redirect(url);
});

// Step 2 — QuickBooks redirects back here with a code
app.get('/callback', async (req, res) => {
  const { code, realmId } = req.query;
  if (!code || !realmId) return res.status(400).send('Missing code or realmId');

  try {
    const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
    const tokenRes = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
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

// Step 3 — refresh token if expired
async function getValidToken(sessionId) {
  const session = tokenStore[sessionId];
  if (!session) throw new Error('Session not found');

  const expiresAt = session.createdAt + (session.expires_in * 1000);
  if (Date.now() < expiresAt - 60000) return session.access_token;

  const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
  const refreshRes = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: `grant_type=refresh_token&refresh_token=${session.refresh_token}`
  });

  const newTokens = await refreshRes.json();
  tokenStore[sessionId] = { ...session, ...newTokens, createdAt: Date.now() };
  return newTokens.access_token;
}

// Step 4 — fetch Profit & Loss report
app.get('/reports/pl', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });

  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];

    const url = `https://quickbooks.api.intuit.com/v3/company/${realmId}/reports/ProfitAndLoss?start_date=${startDate}&end_date=${endDate}&summarize_column_by=Month&minorversion=65`;
    const apiRes = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });

    const data = await apiRes.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Step 5 — fetch Transaction Detail report
app.get('/reports/transactions', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });

  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];

    const url = `https://quickbooks.api.intuit.com/v3/company/${realmId}/reports/TransactionList?start_date=${startDate}&end_date=${endDate}&minorversion=65`;
    const apiRes = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });

    const data = await apiRes.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Step 6 — fetch Cash Flow report
app.get('/reports/cashflow', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });

  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];

    const url = `https://quickbooks.api.intuit.com/v3/company/${realmId}/reports/CashFlow?start_date=${startDate}&end_date=${endDate}&minorversion=65`;
    const apiRes = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });

    const data = await apiRes.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Step 7 — fetch Balance Sheet report
app.get('/reports/balancesheet', async (req, res) => {
  const { session, start_date, end_date } = req.query;
  if (!session) return res.status(400).json({ error: 'Missing session' });

  try {
    const token = await getValidToken(session);
    const realmId = tokenStore[session].realmId;
    const endDate = end_date || new Date().toISOString().split('T')[0];

    const url = `https://quickbooks.api.intuit.com/v3/company/${realmId}/reports/BalanceSheet?end_date=${endDate}&minorversion=65`;
    const apiRes = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });

    const data = await apiRes.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/', (req, res) => res.json({ status: 'GuidedPath API running' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`GuidedPath API running on port ${PORT}`));
