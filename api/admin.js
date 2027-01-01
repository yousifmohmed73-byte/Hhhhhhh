const crypto = require('crypto');
const admin = require('firebase-admin');

function send(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.json(body);
}
function cookieValue(req, name) {
  const raw = req.headers.cookie || '';
  const item = raw.split(';').map(v => v.trim()).find(v => v.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : '';
}
function sign(value) {
  return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(value).digest('hex');
}
function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function validSession(req) {
  const token = cookieValue(req, 'mabrook_admin');
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !process.env.ADMIN_SESSION_SECRET) return false;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}
function db() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error('إعداد Firebase Admin غير مكتمل في Vercel');
    const serviceAccount = JSON.parse(raw);
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  }
  return admin.firestore();
}
const DEF = {
  name:'MABROOK', wa:'201113837318', pay:'الدفع عند الاستلام\nتحويل فودافون كاش\nتحويل إنستاباي', payno:'01113837318', open:'1', logo:'',
  navy:'#0b1736', gold:'#d4af37', white:'#ffffff', features:{delivery:true,cod:true,transfer:true,autoPay:false,coupons:true,reviews:true,wishlist:true,tracking:true,notifications:true,returns:true,support:true,giftCards:true,analytics:true,referrals:false},
  deliveryFees:{'القاهرة':60,'الجيزة':60,'الإسكندرية':70,'القليوبية':65,'الشرقية':75,'الدقهلية':75,'الغربية':75,'المنوفية':70,'البحيرة':80,'كفر الشيخ':80,'دمياط':80,'بورسعيد':85,'الإسماعيلية':80,'السويس':80,'شمال سيناء':120,'جنوب سيناء':130,'بني سويف':80,'الفيوم':80,'المنيا':85,'أسيوط':85,'سوهاج':90,'قنا':95,'الأقصر':100,'أسوان':110,'البحر الأحمر':120,'الوادي الجديد':130,'مطروح':120},
  supportHours:'يوميًا', heroTitle:'ستايلك يبدأ من MABROOK'
};
const SEED = [
  ['جاكيت الفرو الترند','رجالي',450,0,0,'الفرو قابل للإزالة'],
  ['راوند نص سوستة','رجالي',400,750,1100,'عرض الصحاب: قطعة 400، قطعتان 750، ثلاث قطع 1100'],
  ['هودي أعلى خامة','رجالي',0,0,0,'خامة عالية وسعر مناسب'],
  ['جاكيت بوكس فيت جلد طبيعي','رجالي',0,0,0,'للاستفسار عن السعر تواصل معنا']
];
async function all(col) { const snap = await db().collection(col).get(); return snap.docs.map(d => ({ id:d.id, ...d.data() })); }
async function getData() {
  const store = db(), site = store.collection('config').doc('site');
  let conf = await site.get();
  let products = await all('products');
  if (!conf.exists) {
    await site.set(DEF);
    for (const [k, row] of SEED.entries()) {
      const [n,c,a,b,d,t] = row;
      await store.collection('products').doc(String(k+1)).set({i:k+1,n,c,a,b,d,t,imgs:[],stock:20,active:true});
    }
    products = await all('products'); conf = await site.get();
  }
  const orders = await all('orders');
  // New, genuine analytics collection. Legacy/demo visit records are intentionally ignored.
  const visitRows = await all('analytics_visits');
  const today = new Date().toISOString().slice(0,10);
  const visitorsToday = visitRows.filter(v => v.day === today).length;
  return { s:{...DEF,...conf.data()}, p:products, o:orders.sort((a,b)=>(b.ts||0)-(a.ts||0)), inc:await all('income'), u:await all('users'), tickets:await all('tickets'), visitsTotal:visitRows.length, visitorsToday }; 
}
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return send(res,405,{error:'Method not allowed'});
    const body = req.body || {}, action = body.action, x = body.data || {};
    if (action === 'login') {
      const username = process.env.ADMIN_USERNAME || '';
      const password = process.env.ADMIN_PASSWORD || '';
      if (!username || !password || !process.env.ADMIN_SESSION_SECRET) return send(res,500,{error:'أكمل متغيرات دخول الإدارة في Vercel'});
      const u = Buffer.from(String(x.user || ''));
      const p = Buffer.from(String(x.pass || ''));
      const eu = Buffer.from(username), ep = Buffer.from(password);
      const ok = u.length===eu.length && p.length===ep.length && crypto.timingSafeEqual(u,eu) && crypto.timingSafeEqual(p,ep);
      if (!ok) return send(res,401,{error:'اسم المستخدم أو كلمة المرور غير صحيحة'});
      res.setHeader('Set-Cookie',`mabrook_admin=${encodeURIComponent(makeSession())}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`);
      return send(res,200,{ok:true});
    }
    if (action === 'logout') {
      res.setHeader('Set-Cookie','mabrook_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');
      return send(res,200,{ok:true});
    }
    if (action === 'customerOrders') {
      const authHeader = String(req.headers.authorization || '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!idToken) return send(res,401,{error:'سجّل الدخول لعرض طلباتك.'});
      const decoded = await admin.auth().verifyIdToken(idToken);
      const snap = await db().collection('orders').where('uid','==',decoded.uid).get();
      const orders = snap.docs.map(d => ({id:d.id,...d.data()})).sort((a,b)=>(b.ts||0)-(a.ts||0));
      return send(res,200,{orders});
    }
    if (!validSession(req)) return send(res,401,{error:'انتهت الجلسة. سجّل الدخول مرة أخرى.'});
    const store = db(), col = name => store.collection(name), now = Date.now();
    if (action === 'data') return send(res,200,await getData());
    if (action === 'settings') { const {id,...settings}=x; await col('config').doc('site').set(settings,{merge:true}); }
    else if (action === 'product') {
      const v={n:x.n,c:x.c,t:x.t,a:+x.pa,b:+x.pb,d:+x.pd,stock:+x.stock||0,active:x.active!=='0',sizes:x.sizes||'',colors:x.colors||'',sku:x.sku||''};
      if (+x.id) await col('products').doc(String(x.id)).update(v);
      else { const i=now; await col('products').doc(String(i)).set({...v,i,imgs:[]}); }
    }
    else if (action === 'del') await col('products').doc(String(x.id)).delete();
    else if (action === 'img') await col('products').doc(String(x.id)).update({imgs:admin.firestore.FieldValue.arrayUnion(String(x.url||''))});
    else if (action === 'delimg') { const ref=col('products').doc(String(x.id)), snap=await ref.get(), imgs=(snap.data()?.imgs||[]).slice(); imgs.splice(+x.k,1); await ref.update({imgs}); }
    else if (action === 'status') { const ref=col('orders').doc(String(x.oid)), snap=await ref.get(); if(!snap.exists) return send(res,404,{error:'الطلب غير موجود'}); await ref.update({status:x.status,history:admin.firestore.FieldValue.arrayUnion({status:x.status,at:now})}); }
    else if (action === 'payment') await col('orders').doc(String(x.oid)).update({paymentStatus:x.status,paymentNote:x.note||'',paymentReviewedAt:now});
    else if (action === 'income') await col('income').add({date:new Date().toLocaleDateString('en-CA'),note:x.note,sum:+x.sum});
    else if (action === 'ticketStatus') await col('tickets').doc(String(x.id)).update({status:x.status});
    else if (action === 'test') return send(res,200,{ok:true,message:'تم اختبار اتصال لوحة الإدارة بالسيرفر'});
    else return send(res,400,{error:'عملية غير معروفة'});
    return send(res,200,{ok:true});
  } catch (err) {
    console.error('MABROOK admin API:',err);
    return send(res,500,{error:'حدث خطأ أثناء تنفيذ العملية. راجع إعدادات السيرفر.'});
  }
};
