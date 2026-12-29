'use client';
import { FenError } from './errors';
import type { Row } from './row';
import { publicUrl, removeFiles, rpc, rpcRows, signedUrl, supabase, upload } from './supabase';

export type Fields = Record<string, unknown>;

// Products
export const products = (query: string | null, group: string | null, area: string | null, offset: number) =>
  rpcRows('market_products', { p_query: query, p_group: group, p_area: area, p_offset: offset });
export const product = (product: string, area: string | null = null) => rpc('market_product', { p_product: product, p_area: area });
export const storeProducts = (store: string, offset: number) => rpcRows('market_store_products', { p_store: store, p_offset: offset });
export const saveProduct = (store: string, product: string | null, fields: Fields) =>
  rpc('save_market_product', { p_store: store, p_product: product, p_fields: fields });
export async function removeProduct(product: string) {
  await removeFiles('product-photos', (await rpc<string[] | null>('remove_market_product', { p_product: product })) ?? []);
}
export const reportProduct = (product: string, reason: string) => rpc('report_market_product', { p_product: product, p_reason: reason });
export const openProductChat = (product: string) => rpc<string>('open_product_chat', { p_product: product });

// Alerts for parts that are not listed yet
export async function partAlerts(): Promise<Row[]> {
  const { data, error } = await supabase().from('part_alerts').select().order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
export const savePartAlert = (query: string, group: string | null, make: string | null, area: string | null, budget?: number) =>
  budget === undefined
    ? rpc('save_part_alert', { p_query: query, p_group: group, p_make: make, p_area: area })
    : rpc('save_budget_alert', { p_query: query, p_group: group, p_make: make, p_area: area, p_budget: budget });
export const deletePartAlert = (alert: string) => rpc('delete_part_alert', { p_id: alert });

// Areas and delivery
export const areas = () => rpcRows('market_areas_available');
export const deliveryEstimate = (area: string, radius: number, group: string) =>
  rpc('market_delivery_estimate', { p_area: area, p_radius: radius, p_group: group });
export const deliveryRules = (store: string) => rpcRows('market_store_delivery_rules', { p_store: store });
export const setDeliveryRule = (store: string, city: string, area: string | null, enabled: boolean | null, fee: number) =>
  rpc('market_set_delivery_rule', { p_store: store, p_city: city, p_area: area, p_enabled: enabled, p_fee_minor: fee });

// Requests
export type RequestGroup = 'active' | 'closed' | 'expired' | 'draft';
export const myRequests = (group: RequestGroup, offset: number) => rpcRows('market_my_requests', { p_group: group, p_offset: offset });
export const request = (request: string, store: string | null = null) =>
  rpc('market_request_details', { p_request: request, p_store: store });
export const saveRequest = (key: string, fields: Fields) =>
  rpc<string>('extra_parts' in fields ? 'save_market_basket_draft' : 'save_market_request', { p_key: key, p_fields: fields });
export const publishRequest = (request: string) => rpc('publish_market_request', { p_request: request });
export type RequestAction = 'cancel' | 'complete' | 'delete_draft' | 'expand' | 'extend' | 'duplicate' | 'select';
export const requestAction = (
  request: string,
  action: RequestAction,
  { value = null, offer = null, key = null, version = null }: { value?: number | null; offer?: string | null; key?: string | null; version?: string | null } = {},
) =>
  rpc<string>('market_request_action', {
    p_request: request, p_action: action, p_value: value, p_offer: offer, p_key: key, p_offer_version: version,
  });
export const recordView = (request: string, store: string) => rpc('record_request_view', { p_request: request, p_store: store });
export const shareRequest = (request: string, revoke = false) =>
  rpc<string | null>('market_share_request', { p_request: request, p_revoke: revoke });
export const sharedRequest = (token: string) => rpc<Row | null>('market_shared_request', { p_token: token });
export const report = (type: string, target: string, reason: string, store: string | null = null) =>
  rpc('report_market_content', { p_type: type, p_id: target, p_reason: reason, p_store: store });

// Boosts
export const boostOptions = (request: string) => rpc('market_boost_options', { p_request: request });
export const requestBoost = (request: string, key: string, amount: number, method: string, reference: string) =>
  rpc('request_market_boost', { p_request: request, p_key: key, p_amount: amount, p_method: method, p_reference: reference });
export const cancelBoost = (boost: string) => rpc('cancel_market_boost', { p_boost: boost });
export const stockReply = (request: string, store: string, available: boolean) =>
  rpc('urgent_stock_reply', { p_request: request, p_store: store, p_available: available });

// Offers
export type OfferSort = 'total' | 'price' | 'rating' | 'distance' | 'availability' | 'warranty';
export const offers = (request: string, offset: number, sort: OfferSort = 'total', filters: Fields = {}) =>
  rpcRows('market_request_offers', { p_request: request, p_offset: offset, p_sort: sort, ...filters });
export const storeOffers = (store: string, offset: number) => rpcRows('market_store_offers', { p_store: store, p_offset: offset });
export const feed = (store: string, offset: number, filters: Fields = {}) =>
  rpcRows('market_merchant_feed', { p_store: store, p_offset: offset, ...filters });
export const offer = (offer: string) => rpc('market_offer_details', { p_offer: offer });
export const existingOffer = (request: string, store: string) =>
  rpc<Row | null>('market_existing_offer', { p_request: request, p_store: store });
export const saveOffer = (request: string, store: string, fields: Fields, send: boolean) =>
  rpc('save_market_offer', { p_request: request, p_store: store, p_fields: fields, p_send: send });
export const offerAction = (offer: string, action: 'save' | 'unsave' | 'decline' | 'withdraw') =>
  rpc('market_offer_action', { p_offer: offer, p_action: action });
export const ignoreRequest = (request: string, store: string) => rpc('ignore_market_request', { p_request: request, p_store: store });
export const saveMatch = (request: string, store: string, saved: boolean) =>
  rpc('save_market_match', { p_request: request, p_store: store, p_saved: saved });

// Store
export const storePreferences = (
  store: string,
  { enabled = null, delivery = null, groups = null }: { enabled?: boolean | null; delivery?: boolean | null; groups?: string[] | null } = {},
) => rpc('market_store_preferences', { p_store: store, p_enabled: enabled, p_delivery: delivery, p_part_groups: groups });
export const setBranchCoordinates = (store: string, position: number, lat: number, lng: number) =>
  rpc('set_market_branch_coordinates', { p_store: store, p_position: position, p_lat: lat, p_lng: lng });
export const storeInsights = (store: string, days: 7 | 30 | 90) => rpc('market_store_insights', { p_store: store, p_days: days });
export const subscription = (store: string) => rpc('merchant_subscription_details', { p_store: store });
export const billing = (store: string) => rpc('seller_billing', { p_store: store });
export const startTrial = (store: string) => rpc('start_seller_trial', { p_store: store });
export async function submitPayment(p: {
  store: string; key: string; kind: 'plan' | 'ad'; item: string; product: string | null; method: string; reference: string; proof: Blob;
}) {
  const path = `proof/${p.store}/${p.key}.${p.proof.type === 'image/png' ? 'png' : 'jpg'}`;
  await upload('payment-proofs', path, p.proof);
  return rpc('submit_seller_payment', {
    p_store: p.store, p_key: p.key, p_kind: p.kind, p_item: p.item, p_product: p.product, p_method: p.method, p_reference: p.reference, p_proof: path,
  });
}
export const cancelPayment = (payment: string) => rpc('cancel_seller_payment', { p_payment: payment });

// Smart features
export const advancedFeatures = () => rpc('market_advanced_features');
export const expansionPreview = (request: string) => rpc('market_expansion_preview', { p_request: request });
export const approveExpansion = (request: string, key: string, from: number, to: number) =>
  rpc('approve_market_expansion', { p_request: request, p_key: key, p_old_radius: from, p_new_radius: to });
export const priceInsight = (request: string, condition: string | null = null, originality: string | null = null) =>
  rpc('market_price_insight', { p_request: request, p_condition: condition, p_originality: originality });
export async function assist(kind: 'image' | 'voice', locale: string, data: string): Promise<Row> {
  const result = await supabase().functions.invoke<Row>('market-assist', { body: { kind, locale, consent: 'media-ai-v1', data } });
  if (!result.error) return result.data ?? {};
  let code = '';
  try {
    code = String(((await (result.error as { context?: Response }).context?.json()) as { code?: string } | undefined)?.code ?? '');
  } catch {
    // The response had no readable body.
  }
  throw new FenError(/^AI_[A-Z_]+$/.test(code) ? code : 'AI_UNAVAILABLE');
}

// Photos: product photos are public, everything else opens through a short-lived link.
const bucketFor = (path: string) => (path.startsWith('product/') ? 'product-photos' : 'marketplace-photos');
export const photoUrl = async (path: string) =>
  path.startsWith('product/') ? publicUrl('product-photos', path) : signedUrl('marketplace-photos', path);

/** A photo place in a form: one already stored, one just chosen, or a stored one with its chosen file still at hand for the preview. */
export type Slot = { path?: string; file?: Blob } | null;
export const slotsFor = (paths: string[]): Slot[] => [0, 1, 2].map((n) => (paths[n] ? { path: paths[n] } : null));
/** Uploads new photos, removes the ones taken out and returns the places as stored. Paths keep the numbering the app uses. */
export async function syncPhotos(prefix: string, slots: Slot[], existing: string[]): Promise<Slot[]> {
  const kept = new Set(slots.flatMap((slot) => slot?.path ?? []));
  const free = [0, 1, 2].map((n) => `${prefix}/${n}.jpg`).filter((path) => !kept.has(path));
  const stored: Slot[] = [];
  for (const slot of slots) {
    if (!slot || slot.path) {
      stored.push(slot);
      continue;
    }
    const path = free.shift();
    if (!path || !slot.file) throw new FenError('PHOTO_INVALID');
    await upload(bucketFor(path), path, slot.file);
    stored.push({ path, file: slot.file });
  }
  const used = new Set(stored.flatMap((slot) => slot?.path ?? []));
  const stale = existing.filter((path) => !used.has(path));
  if (stale.length) await removeFiles(bucketFor(stale[0]!), stale);
  return stored;
}
