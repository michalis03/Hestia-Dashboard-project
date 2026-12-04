// Geometry for keeping a room's label away from the device markers drawn on
// top of it. Everything is in the plan's 0–100 viewbox units, so the rule does
// not depend on the rendered pixel size.
export const markerRadius = 2.4;
export const labelFontSize = 3.2;
const labelGap = 0.8;
// The name and the two readouts below it share one block, so a label that
// clears the markers keeps its temperature and humidity text clear too.
const blockHeight = 11;

const round = (value) => Math.round(value * 100) / 100;

export function labelSize(text) {
  const width = Math.max(4, String(text ?? '').length * labelFontSize * 0.58 + 1.2);
  return { width: round(width), height: round(labelFontSize * 1.2) };
}

/** The room-name text box, with `x`/`y` being the SVG anchor (baseline). */
export function labelRect(x, y, text) {
  const { width, height } = labelSize(text);
  return { x: x - width / 2, y: y - height, width, height };
}

function intersectsMarker(rect, x, y) {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
  return Math.hypot(x - nearestX, y - nearestY) < markerRadius;
}

function pointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentDistance(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function edgeDistance(x, y, points) {
  let nearest = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    nearest = Math.min(nearest, segmentDistance(x, y, points[j], points[i]));
  }
  return nearest;
}

function vertexCentroid(points) {
  return points.reduce(
    (sum, [x, y]) => [sum[0] + x / points.length, sum[1] + y / points.length],
    [0, 0],
  );
}

function blockInside(x, y, width, points) {
  const left = x - width / 2;
  const right = x + width / 2;
  const top = y - labelFontSize;
  const bottom = y + blockHeight - labelFontSize;
  for (const [px, py] of [[left, top], [right, top], [right, bottom], [left, bottom]]) {
    if (!pointInPolygon(px, py, points)) return false;
  }
  return pointInPolygon(x, y, points);
}

function clearance(x, y, width, devices) {
  const rect = { x: x - width / 2, y: y - labelFontSize, width, height: blockHeight };
  let nearest = Infinity;
  for (const device of devices) {
    const nearestX = Math.max(rect.x, Math.min(device.x, rect.x + rect.width));
    const nearestY = Math.max(rect.y, Math.min(device.y, rect.y + rect.height));
    nearest = Math.min(nearest, Math.hypot(device.x - nearestX, device.y - nearestY) - markerRadius);
  }
  return nearest;
}

/**
 * Pick the anchor for a room label. The whole label block must sit inside the
 * polygon; among those positions we prefer one that clears every device
 * marker, then the one closest to the room's centre. With no such position the
 * room falls back to its most interior point, a best-effort placement.
 */
export function placeRoomLabel(points, devices = [], text = '') {
  if (!Array.isArray(points) || points.length < 3) return { x: 50, y: 50 };
  const centre = vertexCentroid(points);
  const { width } = labelSize(text);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  let bestClear;
  let bestFallback;
  for (let y = minY + labelFontSize; y <= maxY - (blockHeight - labelFontSize); y += 1) {
    for (let x = minX + width / 2; x <= maxX - width / 2; x += 1) {
      if (!blockInside(x, y, width, points)) continue;
      const room = clearance(x, y, width, devices);
      const distance = Math.hypot(x - centre[0], y - centre[1]);
      if (room >= labelGap && (!bestClear || distance < bestClear.distance)) {
        bestClear = { x, y, room, distance };
      }
      if (!bestFallback || room > bestFallback.room + 0.001
        || (Math.abs(room - bestFallback.room) <= 0.001 && distance < bestFallback.distance)) {
        bestFallback = { x, y, room, distance };
      }
    }
  }
  const chosen = bestClear ?? bestFallback;
  if (!chosen) {
    // No block fits inside the polygon at all: keep the label at the most
    // interior point so a long name in a small room is at least centred.
    let fallback = centre;
    let deepest = -Infinity;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (!pointInPolygon(x, y, points)) continue;
        const edge = edgeDistance(x, y, points);
        if (edge > deepest) {
          deepest = edge;
          fallback = [x, y];
        }
      }
    }
    return { x: fallback[0], y: fallback[1] };
  }
  return { x: round(chosen.x), y: round(chosen.y) };
}

/** True when the room-name box touches any marker. Kept for the tests. */
export function labelTouchesMarker(x, y, text, device) {
  return intersectsMarker(labelRect(x, y, text), device.x, device.y);
}
