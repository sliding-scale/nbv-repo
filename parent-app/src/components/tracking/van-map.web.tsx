import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import {
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  APIProvider,
  ColorScheme,
  Map,
  Polyline,
  useMap,
} from '@vis.gl/react-google-maps';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_CENTER, GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_MAP_ID, VAN_ZOOM } from '@/lib/tracking';
import { OsmVanMap } from './osm-van-map';
import { StopMarker } from './stop-marker';
import type { VanMapProps } from './van-map.types';
import { VanMarker } from './van-marker';

class MapCrash extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const FRAME_PADDING = 56;
/** DirectionsService lives in the routes library. Loaded with the map so the van can follow roads. */
const MAP_LIBRARIES = ['routes'];

/**
 * Camera: frame the van and the stops once. A new fix pans once to that point. The van
 * itself slides every frame, so the camera does not chase each step. "Re-centre" zooms back in.
 */
function CameraController({
  van,
  motion,
  stops,
  loaded,
  follow,
  insets,
}: Omit<VanMapProps, 'stale' | 'onUserPan' | 'path'>) {
  const map = useMap();
  const framed = useRef(false);
  const lastVan = useRef<string | null>(null);
  const lastFollow = useRef(follow);
  const motionNow = useRef(motion);
  motionNow.current = motion;
  const vanKey = van ? `${van.lat},${van.lng}` : null;

  useEffect(() => {
    if (!map || !loaded) return;

    if (!framed.current) {
      framed.current = true;
      lastVan.current = vanKey;
      lastFollow.current = follow;
      const anchor = motion ?? van;
      const points = [...(anchor ? [anchor] : []), ...stops];
      if (points.length === 1) {
        map.setCenter(points[0]);
        map.setZoom(VAN_ZOOM);
      } else if (points.length > 1) {
        const lats = points.map((p) => p.lat);
        const lngs = points.map((p) => p.lng);
        const bounds = {
          north: Math.max(...lats),
          south: Math.min(...lats),
          east: Math.max(...lngs),
          west: Math.min(...lngs),
        };
        // Leave room for the controls drawn over the map.
        map.fitBounds(bounds, {
          top: insets.top + FRAME_PADDING,
          right: insets.right + FRAME_PADDING,
          bottom: insets.bottom + FRAME_PADDING,
          left: insets.left + FRAME_PADDING,
        });
      }
      return;
    }

    const recentred = follow && !lastFollow.current;
    const reportedMoved = vanKey !== lastVan.current;
    lastFollow.current = follow;
    lastVan.current = vanKey;
    const target = motionNow.current ?? van;
    if (!follow || !target) return;
    if (recentred) {
      map.panTo(target);
      if ((map.getZoom() ?? 0) < VAN_ZOOM) map.setZoom(VAN_ZOOM);
    } else if (reportedMoved && van) map.panTo(van);
  }, [map, loaded, vanKey, follow]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Web version of the van map. Google Maps first, OpenStreetMap when Google cannot draw. */
export function VanMap(props: VanMapProps) {
  const scheme = useColorScheme();
  const colors = useTheme();
  const [failed, setFailed] = useState(!GOOGLE_MAPS_API_KEY);
  const drawn = props.motion ?? props.van;

  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY) return undefined;
    const page = window as Window & { gm_authFailure?: () => void };
    const previous = page.gm_authFailure;
    page.gm_authFailure = () => {
      setFailed(true);
      previous?.();
    };
    return () => {
      page.gm_authFailure = previous;
    };
  }, []);

  if (failed) return <OsmVanMap {...props} />;

  return (
    <View style={StyleSheet.absoluteFill}>
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={MAP_LIBRARIES} onError={() => setFailed(true)}>
        <MapCrash fallback={<OsmVanMap {...props} />}>
        <Map
          mapId={GOOGLE_MAPS_MAP_ID}
          colorScheme={scheme === 'dark' ? ColorScheme.DARK : ColorScheme.LIGHT}
          defaultCenter={DEFAULT_CENTER}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI
          clickableIcons={false}
          onDragstart={props.onUserPan}
          style={{ width: '100%', height: '100%' }}
        >
          {props.path.length >= 2 && (
            <Polyline
              path={props.path}
              strokeColor={colors.primary}
              strokeWeight={5}
              strokeOpacity={0.95}
              clickable={false}
              zIndex={0}
            />
          )}
          {props.stops.map((stop) => (
            <AdvancedMarker
              key={stop.kind}
              position={stop}
              anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM_CENTER}
              clickable={false}
              zIndex={1}
            >
              <StopMarker stop={stop} />
            </AdvancedMarker>
          ))}
          {drawn && (
            <AdvancedMarker position={drawn} anchorPoint={AdvancedMarkerAnchorPoint.CENTER} clickable={false} zIndex={2}>
              <VanMarker stale={props.stale} pulse />
            </AdvancedMarker>
          )}
          <CameraController
            van={props.van}
            motion={props.motion}
            stops={props.stops}
            loaded={props.loaded}
            follow={props.follow}
            insets={props.insets}
          />
        </Map>
        </MapCrash>
      </APIProvider>
    </View>
  );
}
