/**
 * Google OAuth 2.0 Integration Utility for OSSI Skill Platform
 * Direct RFC 6749 compliant implementation utilizing native Node.js fetch
 */

function isGoogleOAuthConfigured() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return Boolean(
    clientId &&
    clientSecret &&
    clientId !== 'your_google_client_id_here' &&
    clientSecret !== 'your_google_client_secret_here' &&
    !clientId.startsWith('your_')
  );
}

function getRedirectUri(req) {
  if (process.env.GOOGLE_CALLBACK_URL) {
    return process.env.GOOGLE_CALLBACK_URL;
  }
  // Auto-detect protocol and host from incoming request (supports localhost and tunnels)
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return `${proto}://${host}/auth/google/callback`;
}

function getGoogleAuthUrl(redirectUri, state = '') {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
  });
  if (state) {
    params.set('state', state);
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function exchangeCodeForTokens(code, redirectUri) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google token exchange failed [HTTP ${res.status}]: ${errorText}`);
  }

  return await res.json();
}

async function getGoogleUserInfo(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google user info request failed [HTTP ${res.status}]: ${errorText}`);
  }

  return await res.json();
}

module.exports = {
  isGoogleOAuthConfigured,
  getRedirectUri,
  getGoogleAuthUrl,
  exchangeCodeForTokens,
  getGoogleUserInfo,
};
