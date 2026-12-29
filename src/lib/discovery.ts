'use client';
import { useSyncExternalStore } from 'react';
import type { VehicleLink } from './vehicles';

/** Choices kept on this device only, separately for each account. The app keeps the same ones on the phone. */
export type Area = { id: string; ar: string; en: string };
export type Car = { make: string; model: string; year: number; vin: string };
export type CarDetails = { link: VehicleLink | null; trim: string };
export type Bookmark = { id: string; title: string };
export type SavedSearch = { query: string; group: string | null; area: string | null };
export type ServiceEntry = { id: string; car: string; part: string; days: number; date: string };

type Stored = {
  primaryArea?: Area | null;
  travelArea?: Area | null;
  travelUntil?: string | null;
  radius?: number;
  garage?: Car[];
  vehicles?: Record<string, { link: VehicleLink | null; trim: string }>;
  clients?: Record<string, string>;
  serviceLog?: ServiceEntry[];
  jobs?: Record<string, { car: string; title: string }>;
  workshop?: boolean;
  focus?: 'balanced' | 'requests' | 'shopping';
  quickAction?: 'none' | 'store' | 'radar' | 'bookings';
  searchTarget?: 'request' | 'store';
  storeSort?: 'newest' | 'nearby';
  storeList?: boolean;
  storeCategory?: string | null;
  fulfillment?: 'pickup' | 'delivery';
  matchBudget?: number | null;
  searchHistory?: boolean;
  suggestions?: boolean;
  productHistory?: boolean;
  savedProducts?: Bookmark[];
  recentProducts?: Bookmark[];
  savedSearches?: SavedSearch[];
  recentSearches?: string[];
};
export type Discovery = Required<Stored> & { activeArea: Area | null; vehicle: Car | null };

export const garageLimit = 50;
export const carKey = (car: Car) => JSON.stringify([car.make, car.model, car.year, car.vin.length < 6 ? '' : car.vin.slice(-6)]);
export const carName = (car: Car) => `${car.make} ${car.model} · ${car.year}`;
export const normalizeVin = (raw: string) => raw.toUpperCase().replace(/[\s-]/g, '');
export const validVin = (vin: string) => /^[A-HJ-NPR-Z0-9]{17}$/.test(normalizeVin(vin));

const defaults: Required<Stored> = {
  primaryArea: null, travelArea: null, travelUntil: null, radius: 10, garage: [], vehicles: {}, clients: {}, serviceLog: [], jobs: {},
  workshop: false, focus: 'balanced', quickAction: 'none', searchTarget: 'request', storeSort: 'newest', storeList: false,
  storeCategory: null, fulfillment: 'pickup', matchBudget: null, searchHistory: true, suggestions: true, productHistory: true,
  savedProducts: [], recentProducts: [], savedSearches: [], recentSearches: [],
};

const key = (owner: string) => `fen.discovery.${owner}`;
const cache = new Map<string, { raw: string | null; value: Discovery }>();
const listeners = new Set<() => void>();
const empty = snapshot({});

function snapshot(stored: Stored): Discovery {
  const all = { ...defaults, ...stored };
  if (!(Number.isInteger(all.radius) && all.radius >= 1 && all.radius <= 50)) all.radius = 10;
  if (!Array.isArray(all.garage)) all.garage = [];
  const traveling = all.travelUntil !== null && new Date(all.travelUntil).getTime() > Date.now();
  if (!traveling) all.travelArea = null;
  return { ...all, activeArea: all.travelArea ?? all.primaryArea, vehicle: all.garage[0] ?? null };
}
function read(owner: string): Discovery {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key(owner));
  } catch {
    return empty;
  }
  const known = cache.get(owner);
  if (known && known.raw === raw) return known.value;
  let stored: Stored = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (parsed && typeof parsed === 'object') stored = parsed;
  } catch {
    // A damaged value must never block the page.
  }
  const value = snapshot(stored);
  cache.set(owner, { raw, value });
  return value;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
export function updateDiscovery(owner: string, change: Stored | ((current: Discovery) => Stored)) {
  const current = read(owner);
  const { activeArea: _a, vehicle: _v, ...stored } = current;
  const next = { ...stored, ...(typeof change === 'function' ? change(current) : change) };
  try {
    localStorage.setItem(key(owner), JSON.stringify(next));
  } catch {
    // Private windows can refuse storage: keep the choice for this visit.
    cache.set(owner, { raw: null, value: snapshot(next) });
  }
  listeners.forEach((listener) => listener());
}

export function useDiscovery(owner: string) {
  const value = useSyncExternalStore(subscribe, () => read(owner), () => empty);
  return { ...value, update: (change: Stored | ((current: Discovery) => Stored)) => updateDiscovery(owner, change) };
}

const toggleFirst = <T,>(rows: T[], item: T, same: (a: T) => boolean, keep: boolean, limit: number) =>
  [...(keep ? [item] : []), ...rows.filter((row) => !same(row))].slice(0, limit);

export const rememberSearch = (owner: string, query: string) => {
  const text = query.trim();
  if (text) updateDiscovery(owner, (c) => (c.searchHistory ? { recentSearches: toggleFirst(c.recentSearches, text, (r) => r.toLowerCase() === text.toLowerCase(), true, 6) } : {}));
};
export const rememberProduct = (owner: string, product: Bookmark) =>
  updateDiscovery(owner, (c) => (c.productHistory ? { recentProducts: toggleFirst(c.recentProducts, product, (r) => r.id === product.id, true, 20) } : {}));
export const saveBookmark = (owner: string, product: Bookmark, saved: boolean) =>
  updateDiscovery(owner, (c) => ({ savedProducts: toggleFirst(c.savedProducts, product, (r) => r.id === product.id, saved, 200) }));
export const saveSearch = (owner: string, search: SavedSearch, save: boolean) =>
  updateDiscovery(owner, (c) => ({
    savedSearches: toggleFirst(c.savedSearches, search, (r) => r.query === search.query && r.group === search.group && r.area === search.area, save, 12),
  }));

/** Changes My cars and keeps everything tied to a renamed or removed car in step. */
export function saveGarage(owner: string, cars: Car[], change: { previous?: Car; next?: Car; details?: CarDetails } = {}) {
  updateDiscovery(owner, (c) => {
    const old = change.previous && carKey(change.previous);
    const fresh = change.next && carKey(change.next);
    const clients = { ...c.clients };
    const vehicles = { ...c.vehicles };
    let { serviceLog, jobs } = c;
    if (old) {
      if (old in clients) {
        if (fresh) clients[fresh] = clients[old]!;
        if (fresh !== old) delete clients[old];
      }
      delete vehicles[old];
      serviceLog = serviceLog.flatMap((entry) => (entry.car !== old ? [entry] : fresh ? [{ ...entry, car: fresh }] : []));
      jobs = Object.fromEntries(
        Object.entries(jobs).flatMap(([id, job]) => (job.car !== old ? [[id, job]] : fresh ? [[id, { ...job, car: fresh }]] : [])),
      );
    }
    if (fresh && change.details) vehicles[fresh] = change.details;
    return { garage: cars.slice(0, garageLimit), clients, vehicles, serviceLog, jobs };
  });
}

export const searchPath = (search: SavedSearch) =>
  `/market/products?${new URLSearchParams({ q: search.query, group: search.group ?? '', area: search.area ?? '' })}`;
export function smartMatchPath(d: Discovery) {
  const query = new URLSearchParams({ match: 'true' });
  if (d.vehicle) query.set('q', `${d.vehicle.make} ${d.vehicle.model}`);
  if (d.storeCategory) query.set('group', d.storeCategory);
  if (d.matchBudget) query.set('max_price_minor', String(d.matchBudget));
  return `/market/products?${query}`;
}
