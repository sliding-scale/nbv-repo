import { useRef, useState } from 'react'
import Button from '../common/Button'
import FormField from '../common/FormField'
import Modal from '../common/Modal'
import { inputClass } from '../common/inputClass'
import { DEFAULT_MAP_CENTER, hasMapsKey } from '../../config/maps'
import { useGoogleMapsFailed } from '../../providers/MapsProvider'
import { asLatLng, forwardPoint, reverseAddress } from './geocode'
import PinMap from './PinMap'
import PlaceSearch from './PlaceSearch'

const EMPTY = { label: '', address: '', lat: null, lng: null, placeId: null, notes: '' }

const hasCoords = (d) => Number.isFinite(d.lat) && Number.isFinite(d.lng)

/** Google Maps editor: search an address, or click the map. Both update the pin and the address. */
function MapEditor({ draft, onMove, onPlace }) {
  const position = hasCoords(draft) ? { lat: draft.lat, lng: draft.lng } : null

  return (
    <div className="space-y-3">
      <PlaceSearch biasTo={DEFAULT_MAP_CENTER} onSelect={onPlace} />
      <PinMap position={position} onMove={onMove} className="h-72" />
      <p className="text-xs text-slate-500">
        {position
          ? `Pinned at ${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}. Click the map to fill the address, or type an address to move the pin.`
          : 'Search for an address, click the map, or type an address below.'}
      </p>
    </div>
  )
}

/** OpenStreetMap pin when Google search is unavailable. Clicking and typing still stay in sync. */
function BackupEditor({ draft, onMove }) {
  const position = hasCoords(draft) ? { lat: draft.lat, lng: draft.lng } : null
  return (
    <div className="space-y-3">
      <PinMap position={position} onMove={onMove} className="h-72" />
      <p className="text-xs text-slate-500">
        {position
          ? `Pinned at ${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}. Click the map to fill the address, or type an address to move the pin.`
          : 'Click the map to drop a pin, or type an address below.'}
      </p>
    </div>
  )
}

/**
 * Dialog for setting one location. `savedLocations` lets the admin reuse a location
 * already saved on another student (e.g. siblings sharing a home).
 */
export default function LocationPickerModal({ title, initial, savedLocations = [], onSave, onClose }) {
  const [draft, setDraft] = useState(initial ?? EMPTY)
  const [error, setError] = useState('')
  const lookup = useRef(0)
  const timer = useRef(null)

  const placePin = (raw) => {
    const latLng = asLatLng(raw)
    if (!latLng) return
    clearTimeout(timer.current)
    const token = ++lookup.current
    setDraft((d) => ({ ...d, ...latLng, placeId: null }))
    setError('')
    reverseAddress(latLng).then((address) => {
      if (address && token === lookup.current) setDraft((d) => ({ ...d, address }))
    })
  }

  const typeAddress = (value) => {
    setDraft((d) => ({ ...d, address: value, placeId: null }))
    setError('')
    clearTimeout(timer.current)
    const token = ++lookup.current
    timer.current = setTimeout(async () => {
      if (value.trim().length < 4) return
      const point = await forwardPoint(value.trim())
      if (!point || token !== lookup.current) return
      setDraft((d) => (d.address === value ? { ...d, lat: point.lat, lng: point.lng } : d))
    }, 600)
  }

  const choosePlace = (place) => {
    clearTimeout(timer.current)
    lookup.current += 1
    setDraft((d) => ({
      ...d,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      placeId: place.placeId,
      label: d.label || place.name,
    }))
    setError('')
  }

  const update = (field) => (e) => setDraft((d) => ({ ...d, [field]: e.target.value }))

  const handleSave = () => {
    if (!draft.address.trim()) return setError('Enter or search for an address.')
    if (!hasCoords(draft)) return setError('Place a pin on the map.')
    if (Math.abs(draft.lat) > 90 || Math.abs(draft.lng) > 180) return setError('Those coordinates are out of range.')
    onSave({ ...draft, label: draft.label.trim(), address: draft.address.trim(), notes: draft.notes.trim() })
  }

  const googleReady = hasMapsKey && !useGoogleMapsFailed()
  const Editor = googleReady ? MapEditor : BackupEditor

  return (
    <Modal
      open
      size="xl"
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save location</Button>
        </>
      }
    >
      <div className="space-y-4">
        {savedLocations.length > 0 && (
          <FormField label="Reuse a saved location" htmlFor="loc-saved" optional>
            <select
              id="loc-saved"
              className={inputClass()}
              value=""
              onChange={(e) => {
                const picked = savedLocations[Number(e.target.value)]
                if (picked) {
                  clearTimeout(timer.current)
                  lookup.current += 1
                  setDraft({ ...EMPTY, ...picked.location })
                }
                setError('')
              }}
            >
              <option value="">Choose from {savedLocations.length} saved locations…</option>
              {savedLocations.map((s, i) => (
                <option key={i} value={i}>
                  {s.location.label ? `${s.location.label}: ` : ''}
                  {s.location.address} ({s.usedBy})
                </option>
              ))}
            </select>
          </FormField>
        )}

        <Editor draft={draft} onMove={placePin} onPlace={choosePlace} />

        <FormField label="Address" htmlFor="loc-address" required hint="Filled when you click the map. Typing an address here moves the pin.">
          <input id="loc-address" className={inputClass(error && !draft.address.trim())} value={draft.address} onChange={(e) => typeAddress(e.target.value)} placeholder="House 12, Street 4, Model Town, Lahore" />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Label" htmlFor="loc-label" optional>
            <input id="loc-label" className={inputClass()} value={draft.label} onChange={update('label')} placeholder="e.g. Home, Grandparents, Gate 2" />
          </FormField>
          <FormField label="Notes for the driver" htmlFor="loc-notes" optional>
            <input id="loc-notes" className={inputClass()} value={draft.notes} onChange={update('notes')} placeholder="e.g. Wait at the green gate" />
          </FormField>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  )
}
