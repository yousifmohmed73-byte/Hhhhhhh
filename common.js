const $=q=>document.querySelector(q),esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function theme(s){for(const k of['navy','gold','white'])document.documentElement.style.setProperty('--'+k,s[k])}
firebase.initializeApp(FIREBASE);const db=firebase.firestore(),au=firebase.auth();
const ready=new Promise(r=>{const off=au.onAuthStateChanged(u=>{off();r(u)})});
const C=n=>db.collection(n),all=async n=>(await C(n).get()).docs.map(d=>d.data());
const mail=n=>(/^\d+$/.test(n)?n:[...new TextEncoder().encode(n.trim())].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,60))+'@mabrook.app';
const DEF={name:'MABROOK',wa:'201113837318',pay:'الدفع عند الاستلام\nفودافون كاش\nإنستاباي',payno:'01113837318',open:'1',logo:'',navy:'#0b1736',gold:'#d4af37',white:'#ffffff'};
const SEED=[['جاكيت الفرو الترند','جاكيتات',450,0,0,'الفرو بيتشال'],['راوند نص سوستة','سويت شيرت',400,750,1100,'🔥 عرض الصحاب 🔥'],['هودي أعلى خامة','هوديز',0,0,0,'سعر يناسب الكل وخامة تقعد معاك سنين'],['جاكيت بوكس فيت','جاكيتات',0,0,0,'أعلى خامة، جلد طبيعي']];
const tg=text=>WORKER?fetch(WORKER,{method:'POST',body:text}).then(r=>r.ok).catch(()=>false):Promise.resolve(false);
const price=(p,q)=>{let c=0;if(p.d){c+=Math.floor(q/3)*p.d;q%=3}if(p.b){c+=Math.floor(q/2)*p.b;q%=2}return c+q*p.a};
async function up(f){const d=new FormData();d.append('file',f);d.append('upload_preset',PRESET);const j=await(await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`,{method:'POST',body:d})).json();if(!j.secure_url)throw Error('رفع الصورة فشل');return j.secure_url}
const profile=async u=>u?(await C('users').doc(u.uid).get()).data()||null:null;
async function api(a,x={}){const site=C('config').doc('site'),pd=x.id&&C('products').doc(String(x.id));
if(a=='site'){const u=await ready;let v=localStorage.v;if(!v)v=localStorage.v=C('visits').doc().id;C('visits').doc(v).set({t:Date.now()});
 return{s:{...DEF,...(await site.get()).data()},p:await all('products'),user:await profile(u)}}
if(a=='register'){if(!x.name||!/^\+?\d{10,15}$/.test(x.phone))throw Error('اكتب الاسم ورقم صحيح');const{user}=await au.createUserWithEmailAndPassword(mail(x.name),x.pass);const me={name:x.name,phone:x.phone,date:new Date().toLocaleDateString('en-CA')};await C('users').doc(user.uid).set(me);tg(`👤 حساب جديد\n${me.name}\n${me.phone}`);return{user:me}}
if(a=='signin'){const{user}=await au.signInWithEmailAndPassword(mail(x.name),x.pass);return{user:await profile(user)}}
if(a=='signout')return au.signOut();
if(a=='login'){await au.signInWithEmailAndPassword(mail(x.user),x.pass);return}
if(a=='order'){const p=await all('products');let sum=0;const cart=JSON.parse(x.cart),items=Object.entries(cart).map(([i,q])=>{const r=p.find(z=>z.i==i),c=price(r,q);sum+=c;return`${r.n} × ${q}${c?` = ${c} ج`:' (بالاستفسار)'}`});
 const id=C('orders').doc().id.slice(0,8),o={id,date:new Date().toLocaleString('en-GB'),ts:Date.now(),name:x.name,phone:x.phone,email:x.email,address:x.address,size:x.size,pay:x.pay,cart,items,sum,status:'جديد'};
 await C('orders').doc(id).set(o);tg(`🛒 طلب جديد #${id}\n${o.name}\n${o.phone}\n${o.address}\n${o.size}\n${items.join('\n')}\nالإجمالي: ${sum} ج\n${o.pay}`);return{id,sum}}
if(!await ready&&!au.currentUser)throw Error('سجل دخول');
if(a=='data'){const vs=await all('visits'),conf=await site.get();let p=await all('products');
 if(!conf.exists){await site.set(DEF);for(const[k,[n,c,pa,b,d,t]]of SEED.entries())await C('products').doc(String(k+1)).set({i:k+1,n,c,a:pa,b,d,t,imgs:[]});p=await all('products')}
 return{s:{...DEF,...conf.data()},p,o:(await all('orders')).sort((m,n)=>m.ts-n.ts),inc:await all('income'),u:await all('users'),total:vs.length,online:vs.filter(v=>v.t>Date.now()-120000).length}}
if(a=='settings'){const{id,...s}=x;await site.set(s,{merge:true})}
if(a=='logo')await site.set({logo:await up(x.f)},{merge:true});
if(a=='product'){const v={n:x.n,c:x.c,t:x.t,a:+x.pa,b:+x.pb,d:+x.pd};if(+x.id)await pd.update(v);else{const i=Date.now();await C('products').doc(String(i)).set({...v,i,imgs:[]})}}
if(a=='del')await pd.delete();
if(a=='img')await pd.update({imgs:firebase.firestore.FieldValue.arrayUnion(await up(x.f))});
if(a=='delimg'){const m=(await pd.get()).data().imgs;m.splice(+x.k,1);await pd.update({imgs:m})}
if(a=='status'){await C('orders').doc(x.oid).update({status:x.status});tg(`طلب #${x.oid}: ${x.status}`)}
if(a=='income')await C('income').add({date:new Date().toLocaleDateString('en-CA'),note:x.note,sum:+x.sum});
if(a=='test'&&!await tg('✅ البوت متوصل بمتجر MABROOK'))throw Error('راجع إعدادات الـ Worker')}
