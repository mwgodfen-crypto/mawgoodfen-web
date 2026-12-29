'use client';
import type { Row } from './row';
import { publicUrl, rpc, supabase } from './supabase';

export type VehicleOption = {
  id: string; en: string; ar: string; aliases: string[]; common: boolean; logo: string | null; from: number | null; to: number | null;
};
export type VehicleModel = { years: number[] | null; yearMin: number; yearMax: number; trims: VehicleOption[] };
/** Catalogue ids behind a make and model. `custom` marks a vehicle typed by hand because it was not listed. */
export type VehicleLink = { type?: string; brand?: string; model?: string; trim?: string; custom?: boolean };
export type Submission = { make: string; model: string; year: number; status: string; note: string | null };

const option = (row: Row): VehicleOption => ({
  id: row.id as string,
  en: row.name_en as string,
  ar: row.name_ar as string,
  aliases: (row.aliases as string[] | null) ?? [],
  common: row.in_egypt === true,
  logo: (row.logo_path as string | null) ?? null,
  from: (row.year_from as number | null) ?? null,
  to: (row.year_to as number | null) ?? null,
});
const link = (row: Row | null): VehicleLink | null =>
  typeof row?.brand_id === 'string'
    ? { type: (row.type_id as string) ?? undefined, brand: row.brand_id, model: (row.model_id as string) ?? undefined }
    : null;

/** Empty when this server has no catalogue yet: forms then ask people to type the vehicle. */
export async function vehicleTypes(): Promise<VehicleOption[]> {
  const { data, error } = await supabase().from('vehicle_types').select('id,name_en,name_ar').order('position');
  if (error) {
    if (['PGRST205', 'PGRST202', '42P01'].includes(error.code)) return [];
    throw error;
  }
  return data.map(option);
}
export const vehicleBrands = async (type: string | null) => (await rpc<Row[]>('vehicle_brands', { p_type: type })).map(option);
export const vehicleModels = async (type: string, brand: string) =>
  (await rpc<Row[]>('vehicle_models', { p_type: type, p_brand: brand })).map(option);
export async function vehicleModel(model: string): Promise<VehicleModel | null> {
  const row = await rpc<Row | null>('vehicle_model_options', { p_model: model });
  return row
    ? {
        years: row.years as number[] | null,
        yearMin: row.year_min as number,
        yearMax: row.year_max as number,
        trims: ((row.trims as Row[] | null) ?? []).map(option),
      }
    : null;
}
export const matchVehicle = async (make: string, model: string) =>
  link(await rpc<Row | null>('vehicle_match', { p_make: make, p_model: model }));
export const vehicleSubmissions = () => rpc<Submission[]>('my_vehicle_submissions');
export const vehicleLogo = (path: string) => publicUrl('content-media', path);

/** Sends a typed vehicle to staff. The vehicle stays usable whatever happens, so a failure only means no review yet. */
export async function submitCustomVehicle(
  current: VehicleLink,
  v: { make: string; model: string; year: number; trim?: string; details?: string },
): Promise<VehicleLink> {
  if (!current.custom || !current.type) return current;
  try {
    const { data } = await supabase().auth.getSession();
    if (!data.session) return current;
    const row = await rpc<Row | null>('submit_vehicle', {
      p_fields: { type_id: current.type, make: v.make, model: v.model, year: String(v.year), trim: v.trim ?? '', details: v.details ?? '' },
    });
    const listed = link(row);
    return listed ? { type: current.type, brand: listed.brand, model: listed.model } : current;
  } catch {
    return current;
  }
}
