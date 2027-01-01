const crypto = require('crypto');
const admin = require('firebase-admin');
function db() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error('Firebase Admin is not configured');
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  }
  return admin.firestore();
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const visitorId = String((req.body || {}).visitorId || '');
    if (visitorId.length < 16 || visitorId.length > 128 || !/^[a-zA-Z0-9-]+$/.test(visitorId)) {
      return res.status(400).json({ error: 'Invalid visitor id' });
    }
    const day = new Date().toISOString().slice(0, 10);
    const digest = crypto.createHash('sha256').update(visitorId).digest('hex');
    // One count per browser/device per day; repeated refreshes do not inflate the counter.
    await db().collection('analytics_visits').doc(`${day}_${digest}`).create({ day, createdAt: admin.firestore.FieldValue.serverTimestamp() }).catch(err => {
      if (err.code !== 6 && err.code !== 'already-exists') throw err;
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('MABROOK visit tracking:', err);
    return res.status(500).json({ error: 'Visit tracking unavailable' });
  }
};
