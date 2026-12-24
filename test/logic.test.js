require('../gemeinsam/logic.js');require('../gemeinsam/branchen.js');const T=globalThis.Termin,a=require('assert');
T.configure({...T.DEFAULTS,services:globalThis.Branchen.BRANCHEN[0].services});
const now={d:'2027-01-12',m:620},C=[{name:'Mehmet Yıldız',svc:'bartschnitt'},{name:'Elif Kaya'},{name:'Martina Fink'}];
const p=s=>T.parse(s,now,C),q=s=>T.parse(T.fromTurkish(s),now);
const eq=(r,s,o)=>{for(const k in o)a.deepStrictEqual(k==='cust'?r.cust?.name:r[k],o[k],s+' '+k+' '+JSON.stringify(r))};
const t=(s,o)=>eq(p(s),s,o),tr=(s,o)=>eq(q(s),s+' > '+T.fromTurkish(s),o);
t('Mehmet Bart morgen halb vier',{cust:'Mehmet Yıldız',svc:'bart',days:['2027-01-13'],at:930});
t('yildiz freitag 16 uhr',{cust:'Mehmet Yıldız',days:['2027-01-15'],at:960});
t('nächste Woche Donnerstag vormittag',{days:['2027-01-21'],from:480,to:720,name:''});
t('Freitagvormittag',{days:['2027-01-15'],from:480});t('ab 16 Uhr',{from:960,at:null,name:''});
t('Jonas Moosbrugger 20.1. 14:30 Schnitt und Bart',{days:['2027-01-20'],at:870,svc:'bartschnitt',name:'Jonas Moosbrugger'});
t('übermorgen dreiviertel drei',{days:['2027-01-14'],at:885});t('morgen früh',{days:['2027-01-13'],from:480});
for(const n of ['Dominik','Sabine','Mia','Vera Bartl'])t(n,{days:null,svc:null,name:n});
t('nach der Arbeit',{from:960,name:''});t('3. Februar um 9',{days:['2027-02-03'],at:540});t('Frau Fink heute viertel nach 3',{cust:'Martina Fink',at:915});
t('Termin für Ömer um zehn',{name:'Ömer',at:600});t('Sabine 0664 555 01 88 freitag 10 uhr',{name:'Sabine',phone:'0664 555 01 88',at:600,days:['2027-01-15']});
a(p('Mehmet in 5 Wochen').days.includes('2027-02-16'));
tr('yarın saat 15',{days:['2027-01-13'],at:900});tr("cuma 14'ten sonra",{days:['2027-01-15'],from:840});tr('cuma öğleden sonra',{days:['2027-01-15'],from:780});
tr('salı sabah',{days:['2027-01-19'],from:480,to:720});tr('İş çıkışı',{from:960});tr('yarın üç buçuk',{days:['2027-01-13']});tr('perşembe 3 buçukta',{days:['2027-01-14'],at:930});tr('20 Ocak saat 10',{days:['2027-01-20'],at:600});tr('cumartesi',{days:['2027-01-16']});a.equal(q('Gelecek hafta').days.length,6);
const b=(d,s,x={})=>({id:d+s,d,s,dur:60,st:'ok',src:'web',phone:'',...x}),D='2027-01-13';
a(!T.isFree([b(D,600)],D,630,60,now));a(T.isFree([b(D,600)],D,660,60,now));a(!T.isFree([],D,990,60,now));a(!T.isFree([],'2027-01-16',600,60,now));a(!T.isFree([],'2027-01-12',600,60,now));a(!T.isFree([b(D,600,{st:'hold'})],D,600,60,now));
a.equal(T.waste([],D,570,60).bad,1);a.equal(T.waste([],D,600,60).bad,0);
const C0={profile:T.PROFILE,std:'offen',tage:{},prof:{max:0}},on=(bs,c,x,dur=60,skip)=>T.online({...C0,...c},bs,x,dur,skip),F=(s,x)=>b(D,s,{src:'tel',...x});
a(!on([],{std:'nachmittag'},{d:D,s:660}));a(on([],{std:'nachmittag'},{d:D,s:720}));a(!on([],{std:'vormittag'},{d:D,s:690}),'reicht in den geschlossenen Nachmittag');a(on([],{std:'vormittag'},{d:D,s:660}));
const five=[540,600,660,720,780].map(s=>b(D,s));a(!on(five,{prof:{max:5}},{d:'2027-01-15',s:540}));a(on(five,{prof:{max:5}},{d:'2027-01-18',s:540}));a(on(five.map(x=>({...x,src:'tel'})),{prof:{max:5}},{d:'2027-01-15',s:540}));
// Höchstens 2 am Nachmittag: alle Termine zählen, eigene Zeiten und abgesagte nicht, der eigene steht beim Verschieben nicht im Weg
{const r={std:'ruhig'},z=[F(780),F(900)];a(on([F(780)],r,{d:D,s:900}));a(!on(z,r,{d:D,s:960}));a(on(z,r,{d:D,s:600}));a(on(z,r,{d:D,s:690}),'zählt zum Vormittag, weil er dort beginnt');a(on(z,r,{d:'2027-01-14',s:960}));
a(on([F(780),F(900,{src:'priv'})],r,{d:D,s:960}));a(on([F(780),F(900,{st:'off'})],r,{d:D,s:960}));for(const st of ['hold','req','verify','pay','vor','done'])a(!on([F(780),F(900,{st})],r,{d:D,s:960}),st);a(on(z,r,{d:D,s:960},60,z[1].id));a(!on([...z,F(840)],r,{d:D,s:960}),'der Betrieb hat selbst mehr eingetragen');a.deepEqual(T.haelften({...C0,...r},z,D),[0,1]);}
// Ausnahme nur an ihrem Tag, gelöschtes Profil fällt auf den Standard zurück
{const t={std:'vormittag',tage:{[D]:'nachmittag','2027-01-14':'weg'}};a(on([],t,{d:D,s:780}));a(!on([],t,{d:D,s:600}));a(!on([],t,{d:'2027-01-14',s:780}));a(on([],t,{d:'2027-01-14',s:600}));a.equal(T.ausnahme({...C0,...t},'2027-01-14'),null);}
a(T.suggest([],60,now,{},{ok:x=>on([],{std:'nachmittag'},x)}).list.every(x=>x.s>=720));a(T.folge([],{d:D,s:600},60,T.toMs('2027-01-12',540),null,3,x=>on([],{std:'nachmittag'},x)).every(x=>x.s>=720));
for(const [n,o] of [['0664 555 01 99',1],['+49 151 23456789',1],['0041 79 555 01 99',1],['+43 (0)664 5550199',1],['+90 532 5550199',1],['123',0]])a.equal(T.phoneOk(n),!!o,n);

{const l={d:'2026-12-29',s:840,svc:'herren'},r=T.rhythm([],l,60,now);a.equal(r.length,3);a(r.every(x=>T.diff(l.d,x.d)>=28&&T.diff(l.d,x.d)<=35&&x.s===840));a(r.some(x=>T.diff(l.d,x.d)===28)&&r.some(x=>T.diff(l.d,x.d)===35));
const o=T.rhythm([],{d:'2026-06-02',s:600},60,now);a(o.length===3&&o.every(x=>x.d>=now.d));}
T.configure({...T.DEFAULTS,away:[{id:1,from:'2027-01-25',to:'2027-02-05',note:'Urlaub'}]});
a(!T.isFree([],'2027-01-25',600,60,now)&&!T.isFree([],'2027-02-05',600,60,now)&&T.isFree([],'2027-02-08',600,60,now));
{const r=T.rhythm([],{d:'2026-12-29',s:840},60,now);a(r.length&&r.every(x=>x.d>'2027-02-05'));a(T.suggest([],60,now,p('25.1.')).list.every(x=>T.hours(x.d)));}
T.configure(T.DEFAULTS);

{const k=T.calendarLinks({d:'2027-01-14',s:900,dur:60},'Termin bei Salon Test: Schnitt & Bart','x'),g=new URL(k.google).searchParams,o=new URL(k.outlook).searchParams;
a.equal(g.get('dates'),'20270114T150000/20270114T160000');a.equal(g.get('ctz'),'Europe/Vienna');a.equal(g.get('text'),'Termin bei Salon Test: Schnitt & Bart');a.equal(o.get('startdt'),'2027-01-14T15:00:00+01:00');
a.equal(new URL(T.calendarLinks({d:'2027-04-14',s:900,dur:60},'','').outlook).searchParams.get('enddt'),'2027-04-14T16:00:00+02:00');}
console.log('Logiktests ok');
// Salonzeit
a.deepEqual(T.wien(Date.UTC(2027,0,12,9,20)),{d:'2027-01-12',m:620});a.deepEqual(T.wien(Date.UTC(2027,6,1,22,30)),{d:'2027-07-02',m:30});
for(const [d,m] of [['2027-01-12',620],['2027-03-28',540],['2027-10-31',540],['2027-07-01',0]])a.deepEqual(T.wien(T.toMs(d,m)),{d,m});
T.configure({...T.DEFAULTS,services:[{id:'herren',name:'Herrenschnitt',price:45},{id:'s9',name:'Glätten (lang)',price:80}]});
a.equal(p('Mia Glätten (lang) morgen').svc,'s9');a.equal(p('Mia haarschnitt morgen').svc,'herren');a.equal(T.SERVICES.length,2);
console.log('Zeit und Leistungen ok');

T.configure(T.DEFAULTS);
for(const [d,n] of [['2027-03-29','Ostermontag'],['2027-05-06','Christi Himmelfahrt'],['2027-05-17','Pfingstmontag'],['2027-05-27','Fronleichnam'],['2026-12-25','Christtag'],['2028-04-17','Ostermontag']])a.equal(T.holiday(d),n,d);
a(!T.holiday('2027-03-26')&&!T.hours('2026-12-25')&&T.hours('2026-12-28'));T.configure({...T.DEFAULTS,frei:false});a(T.hours('2026-12-25'));console.log('Feiertage ok');

// Eigene Dauer, Puffer, Pause und mehrere Plätze
{const S=[{id:'k',name:'Kurz',dur:15,puf:0},{id:'l',name:'Lang',dur:120,puf:30}],o={...T.DEFAULTS,services:S,open:{3:[480,1080,720,840]}},x=[b(D,480,{dur:120,puf:30})];T.configure(o);
a.equal(T.cfg.dur,15);a(!T.isFree(x,D,615,15,now));a(T.isFree(x,D,630,15,now));a(!T.isFree([],D,690,60,now),'Pause');a(T.isFree([],D,840,60,now));
a.deepEqual(T.streifen(x,D,5).map(n=>n==null?n:+n.toFixed(2)),[1,.25,null,0,0]);
T.configure({...o,plaetze:2});a(T.isFree(x,D,480,120,now));a(!T.isFree([...x,b(D,540,{id:2})],D,570,15,now));a(T.isFree([...x,b(D,540,{id:2})],D,495,45,now));console.log('Dauer, Pause, Plätze ok');}
T.configure({...T.DEFAULTS,land:'DE'});a.equal(T.holiday('2027-03-26'),'Karfreitag');a(!T.holiday('2027-05-27'));a.equal(T.phoneKey('0151 23456789'),'+4915123456789');
T.configure(T.DEFAULTS);const e=(s,o)=>eq(T.wunsch(s,now,'en'),s+' > '+T.fromEnglish(s),o);
e('friday after 3pm',{days:['2027-01-15'],from:900});e('tomorrow morning',{days:['2027-01-13'],from:480});e('January 20 at 10',{days:['2027-01-20'],at:600});e('next week',{});
a.equal(T.dayName('2027-01-12',now,'fr'),'Aujourd’hui');a.equal(T.dateText('2027-01-14','de-sie'),'14. Jänner');a.equal(T.dayName('2027-01-14',now,'tr'),'Perşembe');console.log('Sprachen ok');

// Slotlänge und Sicherheit
{const S=[{id:'k',name:'Kontrolle',dur:null}],o={...T.DEFAULTS,services:S,slot:15,open:{3:[480,540]}};const n=x=>{T.configure({...o,sicher:x});let bs=[],r=[];for(;;){const z=T.daySlots(bs,D,T.SERVICES[0].plan,now)[0];if(!z)return r;r.push(z.s-480);bs.push(b(D,z.s,{id:'q'+z.s,dur:15,plan:T.SERVICES[0].plan}));}};
a.deepEqual(n(0),[0,15,30,45]);a.deepEqual(n(-20),[0,12,24,36,48]);a.deepEqual(n(20),[0,18,36]);T.configure({...T.DEFAULTS,sicher:10});a.equal(T.planen(60),65);console.log('Slot und Sicherheit ok');}

// Verlängern: nur die zusätzliche Zeit zählt, Puffer, Pause, Schluss und mehrere Plätze zählen mit
{const o={...T.DEFAULTS,services:[{id:'k',name:'Kurz',dur:10,puf:0}],open:{3:[480,1080,720,780]}},z=(b,dur,bs=[],p)=>{const r=T.dehnen([b,...bs],b,dur,p);return[r.passt,r.plan,r.frei,r.zu,r.wer.map(x=>x.id).join()]};T.configure(o);const k=b(D,600,{dur:10});
a.deepEqual(z(k,30),[true,30,1440,null,'']);a.deepEqual(z(k,30,[b(D,630,{id:'n'})]),[true,30,630,null,'n'],'genau anschließend');a.deepEqual(z(k,35,[b(D,630,{id:'n'})]),[false,35,630,null,'n']);
for(const st of ['hold','verify','pay','req','vor','done'])a(!z(k,60,[b(D,615,{id:'n',st})])[0],st);for(const st of ['off','no'])a(z(k,60,[b(D,615,{id:'n',st})])[0],st);a(!z(k,60,[b(D,615,{id:'n',src:'priv'})])[0],'eigene Zeit');
a.deepEqual(z({...k,puf:20},30,[b(D,640,{id:'n'})]),[false,50,640,null,'n'],'Pause danach zählt mit');a.equal(z(k,150)[3],'pause');a.equal(z(b(D,1020,{dur:30}),90)[3],'schluss');a.equal(z(b(D,1020,{dur:60}),60)[3],null);a.equal(z(b(D,1380,{dur:30}),90)[0],false,'nicht über Mitternacht');
a(z(k,60,[b(D,600,{id:'v',dur:10})])[0],'schon bestehende Überschneidung stört nicht');a(!z(b(D,600,{dur:60}),90,[b(D,630,{id:'v'})])[0]);
T.configure({...o,plaetze:2});a(z(k,60,[b(D,600,{id:'x'})])[0],'zweiter Platz');a.deepEqual(z(k,60,[b(D,600,{id:'x'}),b(D,630,{id:'y'})]),[false,60,630,null,'x,y']);a(z(k,60,[b(D,615,{id:'x',dur:15}),b(D,630,{id:'y',dur:15})])[0],'nacheinander auf dem zweiten Platz');a(!z(k,60,[b(D,630,{id:'x',voll:true})])[0]);
T.configure({...o,sicher:20});a.equal(z(k,30)[1],35);T.configure({...o,sicher:-50});a.equal(z({...k,plan:20},30)[1],20,'nie weniger als bisher');
const S=globalThis.Sprache||(require('../gemeinsam/sprache.js'),globalThis.Sprache),x={'zeit.minuten':'{n} Min.','zeit.stunden':'{n} Std.'};a.deepEqual([45,60,90,120,130,150].map(n=>S.dauer(x,n,'de')),['45 Min.','1 Std.','90 Min.','2 Std.','2 Std. 10 Min.','2,5 Std.']);console.log('Verlängern ok');}

// Folgetermin: verschiedene Tage nach dem alten Termin, gleiche Uhrzeit zuerst, Frist
{T.configure(T.DEFAULTS);const ms=T.toMs('2027-01-11',540),alt={d:'2027-01-14',s:840},l=T.folge([],alt,60,ms);a.equal(l.length,3);a.equal(new Set(l.map(x=>x.d)).size,3);a(l.every(x=>x.d>alt.d&&x.s===840),JSON.stringify(l));
a.equal(T.frist(ms,'2027-01-20',600),ms+48*36e5);a.equal(T.frist(ms,'2027-01-12',600),T.toMs('2027-01-12',420));a.equal(T.frist(ms,'2027-01-11',720),null);
a(T.mobil('0664 1234567')&&!T.mobil('05572 12345')&&T.mobil('+39 333 1234567')&&!T.mobil(''));console.log('Folgetermin ok');}
