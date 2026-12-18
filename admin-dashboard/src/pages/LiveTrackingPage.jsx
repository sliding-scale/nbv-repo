import { useMemo, useState } from 'react'
import PageHeading from '../components/common/PageHeading'
import FleetMap from '../components/live-tracking/FleetMap'
import LiveVehicleList from '../components/live-tracking/LiveVehicleList'
import VehicleDetailsModal from '../components/vehicle-details/VehicleDetailsModal'
import useNow from '../hooks/useNow'
import { useStudents } from '../store/StudentsContext'
import { useVehicles } from '../store/VehiclesContext'
import { indexById } from '../utils/dashboard'
import { hasPosition, isActiveVehicle, movementStateFor } from '../utils/liveTracking'

/**
 * Live map of every in-service van. Positions update in real time from the vehicles
 * subscription; clicking a van (on the map or via the list's info button) opens its details.
 */
export default function LiveTrackingPage() {
  useNow(30_000) // keeps "x min ago" labels fresh
  const { vehicles } = useVehicles()
  const { students } = useStudents()
  const vehiclesById = useMemo(() => indexById(vehicles), [vehicles])
  const active = useMemo(() => vehicles.filter(isActiveVehicle), [vehicles])
  const onMap = useMemo(() => active.filter(hasPosition), [active])

  const [detailsId, setDetailsId] = useState(null)
  const [highlightedId, setHighlightedId] = useState(null)
  const [focus, setFocus] = useState(null) // { id, at } — a new object re-focuses even the same van
  const [dropoffVanIds, setDropoffVanIds] = useState(() => new Set())
  const detailsVehicle = vehiclesById[detailsId]
  const dropoffs = useMemo(
    () =>
      students
        .filter((student) => student.status === 'active' && dropoffVanIds.has(student.vehicleId) && student.dropoffLocation)
        .map((student) => ({
          id: student.id,
          name: student.fullName,
          lat: student.dropoffLocation.lat,
          lng: student.dropoffLocation.lng,
        })),
    [students, dropoffVanIds],
  )

  const toggleDropoff = (id, on) => {
    setDropoffVanIds((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const moving = onMap.filter((v) => movementStateFor(v) === 'moving').length
  const unlocated = active.length - onMap.length

  const openDetails = (v) => {
    setHighlightedId(v.id)
    setDetailsId(v.id)
  }
  const locate = (v) => {
    setHighlightedId(v.id)
    setFocus({ id: v.id, at: Date.now() })
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeading
        title="Live tracking"
        description={[
          `${onMap.length} of ${active.length} active vans on the map`,
          `${moving} moving`,
          unlocated > 0 && `${unlocated} with no location yet`,
        ]
          .filter(Boolean)
          .join(' · ')}
      />

      <div className="grid gap-4 lg:h-[calc(100dvh-12rem)] lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="h-[60dvh] min-h-[360px] lg:h-full">
          <FleetMap
            vehicles={onMap}
            vehiclesById={vehiclesById}
            highlightedId={highlightedId}
            focus={focus}
            onSelectVehicle={openDetails}
            dropoffs={dropoffs}
          />
        </div>
        <div className="h-[420px] lg:h-full">
          <LiveVehicleList
            vehicles={active}
            highlightedId={highlightedId}
            onLocate={locate}
            onOpenDetails={openDetails}
            dropoffVanIds={dropoffVanIds}
            onToggleDropoff={toggleDropoff}
          />
        </div>
      </div>

      {detailsVehicle && <VehicleDetailsModal vehicle={detailsVehicle} onClose={() => setDetailsId(null)} />}
    </div>
  )
}
