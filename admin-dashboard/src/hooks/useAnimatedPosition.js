import { useEffect, useRef, useState } from 'react'

// The backend polls the GPS provider every 30 s (backend/convex/crons.ts). Each glide should
// last about as long as the gap until the next fix, so the van keeps moving instead of
// dashing to a point and waiting there.
const EXPECTED_UPDATE_INTERVAL_MS = 30_000
const MIN_DURATION_MS = 1000
const MAX_DURATION_MS = 45_000
// Jumps longer than this (a GPS glitch, or a van that was off the map for a while) aren't animated.
const MAX_ANIMATED_JUMP_M = 3000

function distanceM(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

/**
 * Glides from the previous position to `target` instead of jumping. The glide lasts about as
 * long as the gap between the last two updates, so a van keeps moving until its next fix arrives.
 * The trade-off: the drawn van trails its latest reported position by up to one update interval.
 */
export default function useAnimatedPosition(target) {
  const [position, setPosition] = useState(target)
  const current = useRef(target)
  const lastUpdateAt = useRef(0)

  useEffect(() => {
    const from = current.current
    if (from.lat === target.lat && from.lng === target.lng) return

    const now = performance.now()
    const gap = lastUpdateAt.current ? now - lastUpdateAt.current : EXPECTED_UPDATE_INTERVAL_MS
    lastUpdateAt.current = now
    // A long gap means the van sat still (or updates paused); don't crawl for minutes after it.
    const duration = gap > MAX_DURATION_MS ? EXPECTED_UPDATE_INTERVAL_MS : Math.max(MIN_DURATION_MS, gap)

    const jump = (to) => {
      current.current = to
      setPosition(to)
    }
    if (distanceM(from, target) > MAX_ANIMATED_JUMP_M || document.hidden) {
      jump(target)
      return
    }

    let frame
    const step = (time) => {
      const t = Math.min(1, (time - now) / duration)
      // Linear, so consecutive glides join up without the van slowing down at every fix.
      jump({ lat: from.lat + (target.lat - from.lat) * t, lng: from.lng + (target.lng - from.lng) * t })
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target.lat, target.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  return position
}

/**
 * Turns a 0–360° heading into a continuous angle (e.g. 350° → 370° rather than 10°), so a
 * CSS rotate transition always takes the short way round.
 */
export function useContinuousHeading(heading) {
  const angle = useRef(heading ?? 0)
  if (heading !== null && heading !== undefined) {
    const delta = ((heading - angle.current) % 360 + 540) % 360 - 180
    angle.current += delta
  }
  return angle.current
}
