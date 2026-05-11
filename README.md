# GuidedPath Backend API

## Deploy to Railway.app

1. Go to railway.app and create a free account
2. Click "New Project" → "Deploy from GitHub repo"
3. Upload this folder to a new GitHub repo first, then connect it
   OR click "New Project" → "Empty Project" → drag and drop these files

## Set Environment Variables on Railway

In Railway dashboard → your project → Variables tab, add:

QB_CLIENT_ID=ABtYKn8EiyUAgPEHNXfPFSXpibtA832ThrFJnscufg1PR6jvfT
QB_CLIENT_SECRET=xr8XypmxMVKmnHAHdC6DhdNEhyu8Y4YHxU722Oqm
QB_REDIRECT_URI=https://guidedpath-api.up.railway.app/callback
FRONTEND_URL=https://guidedpath.report

## API Endpoints

GET /auth                    → redirects user to QuickBooks login
GET /callback                → QuickBooks redirects here after login
GET /reports/pl?session=X    → Profit & Loss report
GET /reports/transactions?session=X → Transaction list
GET /reports/cashflow?session=X     → Cash Flow
GET /reports/balancesheet?session=X → Balance Sheet
