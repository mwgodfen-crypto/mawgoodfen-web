'use client';
import type { Fields } from './market';
import type { Row } from './row';
import { rpc, rpcRows, signedUrl, upload } from './supabase';

// Chat
export const openChat = (offer: string) => rpc<string>('open_market_chat', { p_offer: offer });
export const chats = (offset: number) => rpcRows('market_chats', { p_offset: offset });
export const chatDetails = (room: string) => rpc('market_chat_details', { p_room: room });
export const messages = (room: string, before: number | null = null) => rpcRows('market_messages', { p_room: room, p_before: before });
export const chatAction = (
  room: string,
  action: 'read' | 'typing' | 'mute' | 'block' | 'report',
  { value = true, reason = null, read = null }: { value?: boolean; reason?: string | null; read?: number | null } = {},
) => rpc('market_chat_action', { p_room: room, p_action: action, p_value: value, p_reason: reason, p_read: read });
export const sendMessage = (room: string, key: string, kind: 'text' | 'location', body: string | null, data: Row = {}) =>
  rpc('send_market_message', { p_room: room, p_key: key, p_kind: kind, p_body: body, p_data: data });
/** The photo is reserved first, uploaded, then released to the other person. */
export async function sendPhoto(room: string, key: string, jpeg: Blob) {
  const params = { p_room: room, p_key: key, p_kind: 'image', p_body: null, p_data: {} };
  const message = await rpc<string>('send_market_message', { ...params, p_stage: true });
  try {
    await upload('market-chat-photos', `${room}/${message}.jpg`, jpeg);
  } catch (error) {
    // A lost reply can hide an upload that worked, so ask the server before giving up.
    return rpc('send_market_message', params).catch(() => Promise.reject(error));
  }
  return rpc('send_market_message', params);
}
export const chatPhoto = (path: string) => signedUrl('market-chat-photos', path);

// Bookings
export const reserve = (offer: string, key: string, method: 'pickup' | 'delivery', version: string) =>
  rpc<string>('reserve_market_offer', { p_offer: offer, p_key: key, p_method: method, p_version: version });
export const offerReservation = (offer: string) => rpc<string | null>('market_offer_reservation', { p_offer: offer });
export const reservations = (store: string | null, offset: number) => rpcRows('market_reservations', { p_store: store, p_offset: offset });
export const reservation = (reservation: string) => rpc('market_reservation_details', { p_reservation: reservation });
export type ReservationAction = 'confirm' | 'reject' | 'cancel' | 'collect' | 'request_extension' | 'approve_extension' | 'deny_extension';
export const reservationAction = (
  reservation: string,
  action: ReservationAction,
  { hours = null, note = null }: { hours?: number | null; note?: string | null } = {},
) => rpc('market_reservation_action', { p_reservation: reservation, p_action: action, p_hours: hours, p_note: note });
export type DeliveryAction = 'confirm' | 'set_eta' | 'dispatch' | 'arrive' | 'verify' | 'renew_code';
export const deliveryAction = (
  reservation: string,
  action: DeliveryAction,
  { minutes = null, code = null }: { minutes?: number | null; code?: string | null } = {},
) => rpc('market_delivery_action', { p_reservation: reservation, p_action: action, p_eta_minutes: minutes, p_code: code });

// Reviews
export const reservationReview = (reservation: string) => rpc<string | null>('market_reservation_review', { p_reservation: reservation });
export async function submitReview(reservation: string, scores: Record<string, number>, comment: string, photo: Blob | null, photoKey: string) {
  if (photo) await upload('market-review-photos', `${reservation}/${photoKey}.jpg`, photo);
  return rpc('submit_market_review', {
    p_reservation: reservation, p_scores: scores, p_comment: comment, p_photo_key: photo ? photoKey : null,
  });
}
export const reviewPhoto = (path: string) => signedUrl('market-review-photos', path);
export const storeReviews = (store: string, offset: number) => rpc('market_store_reviews', { p_store: store, p_offset: offset });
export const reviewAction = (review: string, action: 'reply' | 'report', text: string) =>
  rpc('market_review_action', { p_review: review, p_action: action, p_text: text });

// Locations
export const offerLocation = (offer: string) => rpc('market_offer_location', { p_offer: offer });
export const requestMap = (request: string, filters: Fields = {}) =>
  Object.keys(filters).length
    ? rpc<Row | null>('market_request_map_filtered', { p_request: request, ...filters })
    : rpc<Row | null>('market_request_map', { p_request: request });

// Notifications
export const notifications = (offset: number) => rpcRows('market_notification_list', { p_offset: offset });
export const unreadNotifications = () => rpc<number>('market_notification_unread');
export const notificationAction = (action: 'read' | 'read_all' | 'delete', notification: string | null = null) =>
  rpc('market_notification_action', { p_action: action, p_id: notification });
export const notificationPreferences = (p: { push?: boolean; chat?: boolean; reservations?: boolean; marketplace?: boolean } = {}) =>
  rpc('market_notification_preferences', {
    p_push: p.push ?? null, p_chat: p.chat ?? null, p_reservations: p.reservations ?? null, p_marketplace: p.marketplace ?? null,
  });

// Support
export const supportHome = () => rpc('support_home');
export const supportThread = (ticket: string, before: string | number | null = null) =>
  rpc('support_thread', { p_ticket: ticket, p_before: before });
export const openTicket = (key: string, subject: string, body: string) =>
  rpc<string>('open_support_ticket', { p_key: key, p_subject: subject, p_body: body });
export const replyTicket = (ticket: string, body: string) => rpc('reply_support_ticket', { p_ticket: ticket, p_body: body });

// Remote settings and wording kept in the Admin
export const appConfig = () => rpc('app_config');
export const appContent = (slot: 'ui.copy' | 'home.hero' | 'home.banner', locale: string) =>
  rpcRows('app_content', { p_slot: slot, p_locale: locale });
