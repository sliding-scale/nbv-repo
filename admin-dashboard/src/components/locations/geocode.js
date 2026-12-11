import { GOOGLE_MAPS_API_KEY } from '../../config/maps'

/** Map click and drag events hand back either { lat, lng } or a LatLng with methods. */
export function asLatLng(value) {
  if (!value) return null
  const lat = typeof value.lat === 'function' ? value.lat() : value.lat
  const lng = typeof value.lng === 'function' ? value.lng() : value.lng
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng }
}

async function googleGeocode(params) {
  if (!GOOGLE_MAPS_API_KEY) return null
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.searchParams.set('key', GOOGLE_MAPS_API_KEY)
  url.searchParams.set('language', 'en')
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  const data = await fetch(url).then((response) => response.json())
  if (data.status !== 'OK' || !data.results?.[0]) return null
  const result = data.results[0]
  const location = result.geometry?.location
  if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng)) return null
  return { lat: location.lat, lng: location.lng, address: result.formatted_address }
}

async function nominatim(path, params) {
  const url = new URL(`https://nominatim.openstreetmap.org/${path}`)
  url.searchParams.set('format', 'jsonv2')
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  const response = await fetch(url, { headers: { 'Accept-Language': 'en' } })
  if (!response.ok) return null
  return response.json()
}

/** Address for a pin. Google first, then OpenStreetMap when Geocoding is unavailable. */
export async function reverseAddress(latLng) {
  try {
    const google = await googleGeocode({ latlng: `${latLng.lat},${latLng.lng}` })
    if (google?.address) return google.address
  } catch {
    // Fall through to OpenStreetMap.
  }
  try {
    const place = await nominatim('reverse', { lat: latLng.lat, lon: latLng.lng })
    return place?.display_name ?? null
  } catch {
    return null
  }
}

/** Pin for a typed address. Returns null when the text is not a place yet. */
export async function forwardPoint(query) {
  try {
    const google = await googleGeocode({ address: query, components: 'country:PK' })
    if (google) return google
  } catch {
    // Fall through to OpenStreetMap.
  }
  try {
    const places = await nominatim('search', { q: query, limit: '1', countrycodes: 'pk' })
    const place = Array.isArray(places) ? places[0] : null
    if (!place) return null
    const lat = Number(place.lat)
    const lng = Number(place.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    return { lat, lng, address: place.display_name }
  } catch {
    return null
  }
}
