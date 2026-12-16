/** Leaflet page used when Google Maps cannot draw. Tiles come from OpenFreeMap (OpenStreetMap data, no key). */
export const OSM_MAP_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@6.19.0/dist/maplibre-gl.css" />
<style>html,body,#map{height:100%;margin:0;background:#f1f5f9}.maplibregl-ctrl-attrib,.leaflet-control-attribution{font-size:11px}</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/maplibre-gl@6.19.0/dist/maplibre-gl.js"></script>
<script src="https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js"></script>
<script>
var map = L.map('map', { zoomControl: false }).setView([31.5204, 74.3587], 12);
L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/liberty' }).addTo(map);
var stopsLayer = L.layerGroup().addTo(map);
var routeLine = L.polyline([], {
  color: '#2563eb',
  weight: 5,
  opacity: 0.95,
  interactive: false,
  lineCap: 'round',
  lineJoin: 'round'
}).addTo(map);
var vanMarker = null;
var vanLook = '';
var stopsKey = '';
var framed = false;
var lastVan = null;
var lastFollow = true;
function icon(color, size) {
  return L.divIcon({
    className: '',
    html: '<span style="display:block;width:' + size + 'px;height:' + size + 'px;border-radius:999px;background:' + color + ';border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.35)"></span>',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}
function ensureVan(drawn, stale) {
  if (!drawn) {
    if (vanMarker) {
      map.removeLayer(vanMarker);
      vanMarker = null;
      vanLook = '';
    }
    return;
  }
  var look = stale ? 'stale' : 'live';
  if (!vanMarker) {
    vanMarker = L.marker([drawn.lat, drawn.lng], {
      icon: icon(look === 'stale' ? '#94a3b8' : '#2563eb', 18),
      interactive: false,
      zIndexOffset: 1000
    }).addTo(map);
    vanLook = look;
    return;
  }
  vanMarker.setLatLng([drawn.lat, drawn.lng]);
  if (vanLook !== look) {
    vanLook = look;
    vanMarker.setIcon(icon(look === 'stale' ? '#94a3b8' : '#2563eb', 18));
  }
}
function apply(state) {
  var nextStops = JSON.stringify(state.stops || []);
  if (nextStops !== stopsKey) {
    stopsKey = nextStops;
    stopsLayer.clearLayers();
    (state.stops || []).forEach(function (stop) {
      L.marker([stop.lat, stop.lng], {
        icon: icon(stop.kind === 'pickup' ? '#2563eb' : '#16a34a', 14),
        interactive: false
      }).addTo(stopsLayer);
    });
  }
  if (state.lineColor) routeLine.setStyle({ color: state.lineColor });
  var path = state.path || [];
  routeLine.setLatLngs(path.length >= 2 ? path.map(function (point) { return [point.lat, point.lng]; }) : []);
  var drawn = state.motion || state.van;
  ensureVan(drawn, state.stale);
  if (!state.loaded) return;
  var vanKey = state.van ? state.van.lat + ',' + state.van.lng : null;
  if (!framed) {
    framed = true;
    lastVan = vanKey;
    lastFollow = !!state.follow;
    var anchor = state.motion || state.van;
    var points = (anchor ? [anchor] : []).concat(state.stops || []);
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 16);
    else if (points.length > 1) map.fitBounds(points.map(function (point) { return [point.lat, point.lng]; }), { padding: [80, 80] });
    return;
  }
  var recentred = !!state.follow && !lastFollow;
  var reportedMoved = vanKey !== lastVan;
  lastFollow = !!state.follow;
  lastVan = vanKey;
  if (!state.follow || !drawn) return;
  if (recentred) map.setView([drawn.lat, drawn.lng], Math.max(map.getZoom(), 16));
  else if (reportedMoved && state.van) map.panTo([state.van.lat, state.van.lng]);
}
function onMessage(event) {
  if (typeof event.data !== 'string' || event.data.charAt(0) !== '{') return;
  try { apply(JSON.parse(event.data)); } catch (error) {}
}
document.addEventListener('message', onMessage);
window.addEventListener('message', onMessage);
map.on('dragstart', function () {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('pan');
  else if (window.parent && window.parent !== window) window.parent.postMessage('pan', '*');
});
</script>
</body>
</html>`;
