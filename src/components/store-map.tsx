'use client';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useFormat, usePreferences } from '@/app/providers';
import { cn } from '@/lib/cn';
import { env } from '@/lib/env';
import { type Row, num, txt } from '@/lib/row';
import { IconButton } from './ui';

export type Point = [number, number];
export const point = (row: Row | null | undefined): Point | null => {
  const [lat, lng] = [num(row, 'latitude'), num(row, 'longitude')];
  return lat === null || lng === null ? null : [lat, lng];
};

/** Stores on OpenStreetMap. Pins that would overlap are joined into one that zooms in when pressed. */
export function StoreMap({ center, markers, radiusKm = 0, onOpen, onGroup, className }: { center: Point; markers: Row[]; radiusKm?: number; onOpen: (store: Row) => void; onGroup?: (stores: Row[]) => void; className?: string }) {
  const f = useFormat();
  const { t } = f;
  const { reduceMotion, locale } = usePreferences();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const [ready, setReady] = useState(false);
  const zoom = radiusKm === 0 ? 15 : radiusKm > 18 ? 10 : 12;
  const [lat, lng] = center;

  const draw = useEffectEvent((leaflet: typeof import('leaflet'), view: LeafletMap, layer: LayerGroup) => {
    layer.clearLayers();
    const degrees = (360 / 2 ** Math.floor(view.getZoom())) * 0.23;
    const groups = new Map<string, Row[]>();
    for (const store of markers) {
      const place = point(store);
      if (!place) continue;
      const key = place.map((v) => Math.floor(v / degrees)).join();
      groups.set(key, [...(groups.get(key) ?? []), store]);
    }
    for (const stores of groups.values()) {
      const first = stores[0]!;
      const price = num(first, 'price_minor');
      const pin = document.createElement('span');
      pin.className = 'map-pin';
      pin.textContent = stores.length > 1 ? f.n(stores.length) : price === null ? '●' : f.money(price);
      const name = stores.length > 1 ? f.t(`${f.n(stores.length)} محلات`, `${stores.length} stores`) : [txt(first, 'store_name'), price === null ? '' : f.money(price)].filter(Boolean).join(' · ');
      leaflet.marker(point(first)!, { icon: leaflet.divIcon({ html: pin, className: '', iconSize: [0, 0] }), title: name, alt: name }).on('click', () => {
        if (stores.length === 1) onOpen(first);
        else if (view.getZoom() < 18) view.setView(point(first)!, view.getZoom() + 2);
        else onGroup?.(stores);
      }).addTo(layer);
    }
  });

  useEffect(() => {
    let stopped = false;
    let view: LeafletMap | undefined;
    // Leaflet touches `window` as it loads, so it can only be imported in the browser.
    void import('leaflet').then(({ default: leaflet }) => {
      if (stopped || !box.current) return;
      view = leaflet.map(box.current, { center: [lat, lng], zoom, minZoom: 7, maxZoom: 19, zoomControl: false, attributionControl: false, zoomAnimation: !reduceMotion });
      leaflet.tileLayer(env.tileUrl, { maxZoom: 19 }).addTo(view);
      if (radiusKm > 0) leaflet.circle([lat, lng], { radius: radiusKm * 1000, weight: 1.5, color: '#594AFF', fillOpacity: 0.08, interactive: false }).addTo(view);
      const layer = leaflet.layerGroup().addTo(view);
      const redraw = () => draw(leaflet, view!, layer);
      redraw();
      view.on('zoomend', redraw);
      map.current = view;
      setReady(true);
    });
    return () => { stopped = true; map.current = null; view?.remove(); };
  }, [lat, lng, radiusKm, zoom, markers, reduceMotion, locale]);

  return (
    <div className={cn('relative isolate overflow-hidden rounded-card border border-line', className)}>
      <div ref={box} role="region" aria-label={t('خريطة المحلات', 'Map of stores')} className="size-full" dir="ltr" />
      <div className="glass absolute end-3 top-3 z-10 flex flex-col rounded-control border border-line">
        <IconButton name="add" label={t('كبّر', 'Zoom in')} disabled={!ready} onClick={() => map.current?.zoomIn()} />
        <IconButton name="remove" label={t('صغّر', 'Zoom out')} disabled={!ready} onClick={() => map.current?.zoomOut()} />
        <IconButton name="myLocation" label={t('ارجع لمنطقة البحث', 'Recenter on search area')} disabled={!ready} onClick={() => map.current?.setView([lat, lng], zoom)} />
      </div>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="absolute bottom-0 start-0 z-10 rounded-se-control bg-surface/90 px-2 py-0.5 text-[11.5px] text-muted hover:underline"><span className="ltr-text">{env.tileCredit}</span></a>
    </div>
  );
}
