// node scripts/local/seed.mjs: test people, stores, parts, requests and chats for the local backend only.
import { call, key, person, picture, put, sql } from './api.mjs';
import { config } from './config.mjs';

if ((await sql("select 1 from auth.users where email='buyer@example.test'")).length) { console.log('Sample data is already there.'); process.exit(); }
const buyer = await person('buyer@example.test', 'منى عادل', '+201001000001');
const other = await person('buyer2@example.test', 'Karim Fathy', '+201001000002');
const seller = await person('seller@example.test', 'عمر سعيد', '+201001000003');
const rival = await person('seller2@example.test', 'Sara Nabil', '+201001000004');
await person('new@example.test', null, '+201001000005');
const staff = await person('staff@example.test', 'Support Team', '+201001000006');
await sql("insert into public.user_roles(user_id,role) values($1,'admin') on conflict do nothing", [staff.id]);

async function store(owner, name, area, phone, lat, lng, extra) {
  const id = await owner.rpc('save_merchant_application', {
    p_store: { category_id: 'automotive', name, specialization: extra.specialization, description: extra.description, business_phone: phone, business_email: `${owner.email}`, delivery: true },
    p_branches: [{ address: area, opening_hours: '10:00 - 22:00', latitude: lat, longitude: lng }],
  });
  await put(owner, 'merchant-applications', `${owner.id}/${id}/verification`, await picture('stores'));
  await owner.rpc('submit_merchant_application', { p_document: `${owner.id}/${id}/verification`, p_logo: null, p_photo: null });
  await sql("update public.stores set status='verified' where id=$1", [id]);
  await owner.rpc('market_store_preferences', { p_store: id, p_enabled: true, p_delivery: true, p_part_groups: ['filters', 'brakes', 'electrical', 'suspension', 'other'] });
  return id;
}
const nour = await store(seller, 'النور لقطع الغيار', '15 شارع عباس العقاد، مدينة نصر', '+201001000003', 30.0595, 31.3399, { specialization: 'تويوتا وهيونداي', description: 'قطع غيار أصلي وبديل متوافق لكل موديلات تويوتا وهيونداي.' });
const brake = await store(rival, 'Brake House', '8 El Nozha St, Heliopolis', '+201001000004', 30.0771, 31.3422, { specialization: 'Brakes and suspension', description: 'Brake and suspension parts for Japanese and Korean cars.' });
for (const [owner, id] of [[seller, nour], [rival, brake]]) for (const city of ['cairo', 'giza']) await owner.rpc('market_set_delivery_rule', { p_store: id, p_city: city, p_area: null, p_enabled: true, p_fee_minor: 5000 }).catch((e) => console.warn(e.message));

async function product(owner, storeId, art, position, fields) {
  const base = { branch_position: 1, contact_phone: '+201001000003', whatsapp: true, condition: 'new', originality: 'original', description: '', make: '', model: '', ...fields };
  const { id } = await owner.rpc('save_market_product', { p_store: storeId, p_product: null, p_fields: { ...base, status: 'hidden' } });
  await put(owner, 'product-photos', `product/${id}/0.jpg`, await picture(art, position));
  await owner.rpc('save_market_product', { p_store: storeId, p_product: id, p_fields: { ...base, status: 'active' } });
  return id;
}
const pads = await product(seller, nour, 'brake-assembly', 'centre', { title: 'تيل فرامل أمامي كورولا 2016', price_minor: 145000, part_group: 'brakes', make: 'Toyota', model: 'Corolla', description: 'تيل سيراميك للعجل الأمامي. الطقم 4 قطع.' });
await product(seller, nour, 'automotive', 'left', { title: 'فلتر زيت إلنترا', price_minor: 18500, part_group: 'filters', make: 'Hyundai', model: 'Elantra', originality: 'compatible' });
await product(rival, brake, 'parts-hero', 'centre', { title: 'Front brake disc, Lancer', price_minor: 210000, part_group: 'brakes', make: 'Mitsubishi', model: 'Lancer', contact_phone: '+201001000004' });
await product(rival, brake, 'automotive', 'right', { title: 'مساعد أمامي سيراتو', price_minor: 265000, part_group: 'suspension', make: 'Kia', model: 'Cerato', condition: 'refurbished', contact_phone: '+201001000004' });
await product(rival, brake, 'onboarding-stores', 'centre', { title: 'بطارية 70 أمبير', price_minor: 320000, part_group: 'electrical', contact_phone: '+201001000004', description: 'ضمان سنة.' });

const wanted = (fields) => ({ title: 'تيل فرامل أمامي', make: 'Toyota', model: 'Corolla', model_year: 2016, part_group: 'brakes', quantity: 1, condition: 'any', originality: 'any', area_id: 'nasr-city', radius_km: 15, fulfillment: 'either', duration_hours: 72, priority: 'normal', ...fields });
async function request(owner, fields, photo) {
  const id = await owner.rpc('save_market_request', { p_key: key(), p_fields: wanted(fields) });
  if (photo) await put(owner, 'marketplace-photos', `request/${id}/0.jpg`, await picture(photo));
  await owner.rpc('publish_market_request', { p_request: id });
  return id;
}
const offer = (owner, storeId, requestId, fields) => owner.rpc('save_market_offer', { p_request: requestId, p_store: storeId, p_send: true, p_fields: { title: 'تيل فرامل أمامي', price_minor: 140000, quantity: 1, condition: 'new', originality: 'original', delivery: true, delivery_minor: 5000, warranty_days: 90, availability_days: 0, notes: '', ...fields } });

const main = await request(buyer, { notes: 'محتاج الطقم الأصلي لو متاح.', budget_max_minor: 160000 }, 'brake-assembly');
const first = await offer(seller, nour, main, { price_minor: 145000, notes: 'أصلي ياباني، موجود دلوقتي في المحل.' });
await offer(rival, brake, main, { title: 'Front brake pads', price_minor: 118000, originality: 'compatible', warranty_days: 30, delivery: false, delivery_minor: 0 });
const booked = await request(buyer, { title: 'فلتر زيت', part_group: 'filters', model_year: 2018 });
const oil = await offer(seller, nour, booked, { title: 'فلتر زيت', price_minor: 18500 });
await buyer.rpc('market_request_action', { p_request: booked, p_action: 'select', p_value: null, p_offer: oil.id, p_key: null, p_offer_version: oil.updated_at });
const held = await buyer.rpc('reserve_market_offer', { p_offer: oil.id, p_key: key(), p_method: 'pickup', p_version: (await buyer.rpc('market_offer_details', { p_offer: oil.id })).updated_at });
await seller.rpc('market_reservation_action', { p_reservation: held, p_action: 'confirm', p_hours: 24, p_note: null });
await request(other, { title: 'مساعد خلفي', make: 'Kia', model: 'Cerato', model_year: 2019, part_group: 'suspension', area_id: 'heliopolis', priority: 'urgent' });
await request(other, { title: 'Tail light', make: 'Volkswagen', model: 'Golf', model_year: 2014, part_group: 'electrical' });

const room = await buyer.rpc('open_market_chat', { p_offer: first.id });
const say = (who, body) => who.rpc('send_market_message', { p_room: room, p_key: key(), p_kind: 'text', p_body: body, p_data: {} });
await say(buyer, 'السلام عليكم، القطعة لسه موجودة؟');
await say(seller, 'وعليكم السلام، أيوه موجودة. تحب تستلم امتى؟');
await buyer.rpc('save_part_alert', { p_query: 'دينامو', p_group: 'electrical', p_make: 'Toyota', p_area: null });
await buyer.rpc('open_support_ticket', { p_key: key(), p_subject: 'سؤال عن الحجز', p_body: 'ممكن أمد وقت الحجز؟' });
console.log('Sample data ready. Accounts: buyer@, buyer2@, seller@, seller2@, new@, staff@example.test. Password: see testPassword in .local/config.json');
void [pads, call, config];
