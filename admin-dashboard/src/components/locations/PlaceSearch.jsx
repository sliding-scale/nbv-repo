import { useEffect, useRef, useState } from 'react'
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { LoaderCircle, MapPin, Search } from 'lucide-react'
import { inputClass } from '../common/inputClass'
import { SEARCH_REGION_CODES } from '../../config/maps'

const MIN_QUERY_LENGTH = 3
const MAX_TEXT_SEARCH_RESULTS = 20
const REGION_CODES = SEARCH_REGION_CODES.map((c) => c.toUpperCase())

/** Keep a Text Search place only if it lies in one of the configured countries. */
const inSearchRegion = (place) => {
  if (!REGION_CODES.length) return true
  const country = place.addressComponents?.find((c) => c.types.includes('country'))
  return !country || REGION_CODES.includes(country.shortText?.toUpperCase())
}

/**
 * Custom address search on top of Google Places (new Places API).
 * Autocomplete gives at most 5 suggestions, so a Text Search (up to 20 places) runs alongside it
 * and its results are appended, without duplicates, to a scrollable list.
 * Calls onSelect({ name, address, lat, lng, placeId }) when the admin picks a result.
 */
export default function PlaceSearch({ onSelect, biasTo }) {
  const places = useMapsLibrary('places')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const sessionToken = useRef(null)
  // Results from an earlier, longer query aren't shown once the query gets too short.
  const shown = query.trim().length >= MIN_QUERY_LENGTH ? results : []

  // Fetch results as the admin types (debounced).
  useEffect(() => {
    const input = query.trim()
    if (!places || input.length < MIN_QUERY_LENGTH) return

    let stale = false
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      sessionToken.current ??= new places.AutocompleteSessionToken()
      const bias = biasTo && { center: biasTo, radius: 30000 }

      const autocomplete = places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        sessionToken: sessionToken.current,
        ...(REGION_CODES.length && { includedRegionCodes: SEARCH_REGION_CODES }),
        ...(bias && { locationBias: bias }),
      }).then(({ suggestions }) =>
        suggestions
          .filter((s) => s.placePrediction)
          .map(({ placePrediction: p }) => ({
            id: p.placeId,
            main: p.mainText?.toString() ?? p.text.toString(),
            secondary: p.secondaryText?.toString() ?? '',
            prediction: p,
          })),
      )

      const textSearch = places.Place.searchByText({
        textQuery: input,
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'addressComponents'],
        maxResultCount: MAX_TEXT_SEARCH_RESULTS,
        ...(REGION_CODES.length === 1 && { region: SEARCH_REGION_CODES[0] }),
        ...(bias && { locationBias: bias }),
      }).then(({ places: found }) =>
        found.filter(inSearchRegion).map((place) => ({
          id: place.id,
          main: place.displayName ?? place.formattedAddress ?? '',
          secondary: place.formattedAddress ?? '',
          place,
        })),
      )

      const [ac, ts] = await Promise.allSettled([autocomplete, textSearch])
      if (stale) return
      const merged = []
      const seen = new Set()
      for (const r of [ac, ts]) {
        if (r.status !== 'fulfilled') continue
        for (const item of r.value) {
          if (seen.has(item.id)) continue
          seen.add(item.id)
          merged.push(item)
        }
      }
      if (ac.status === 'rejected' && ts.status === 'rejected') {
        console.error(ac.reason, ts.reason)
        setError('Address search failed. Check that the Places API is enabled for your key.')
      }
      setResults(merged)
      setLoading(false)
    }, 300)

    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, places, biasTo])

  const choose = async (item) => {
    try {
      let place = item.place
      if (!place) {
        place = item.prediction.toPlace()
        await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] })
      }
      sessionToken.current = null // a selection ends the billing session
      setQuery('')
      setResults([])
      onSelect({
        name: place.displayName ?? '',
        address: place.formattedAddress ?? item.prediction?.text.toString() ?? '',
        lat: place.location.lat(),
        lng: place.location.lng(),
        placeId: place.id,
      })
    } catch (err) {
      console.error(err)
      setError('Could not load that place. Try another result.')
    }
  }

  return (
    <div>
      <label className="relative block">
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={places ? 'Search for an address or place…' : 'Loading Google Maps…'}
          disabled={!places}
          className={`${inputClass()} pr-9 pl-9`}
          autoFocus
        />
        {loading && (
          <LoaderCircle size={16} className="absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </label>

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}

      {shown.length > 0 && (
        <ul className="mt-1 max-h-64 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white">
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => choose(item)}
                className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
              >
                <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-slate-900">{item.main}</span>
                  {item.secondary && item.secondary !== item.main && (
                    <span className="block truncate text-xs text-slate-500">{item.secondary}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
