// At 150%, 2560 physical pixels become 1707 DIPs and converting back
// gives 2561. Use the actual monitor bounds for both UIA and input.
function displayPixels(screen, driver, display) {
  const estimate = screen.dipToScreenRect(null, display.bounds);
  if (!driver.monitorPixels) return estimate;
  const physical = driver.monitorPixels(estimate);
  const tolerance = Math.ceil(display.scaleFactor || 1) + 1;
  if (
    !physical ||
    !["x", "y", "width", "height"].every(
      (key) =>
        Number.isSafeInteger(physical[key]) &&
        Math.abs(physical[key] - estimate[key]) <= tolerance,
    ) ||
    physical.width <= 0 ||
    physical.height <= 0
  )
    throw Error("Display changed. Ask again.");
  return physical;
}
function gridPixel(bounds, { x, y }) {
  if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1000))
    throw Error("Invalid position");
  const axis = (origin, extent, value) =>
    origin + Math.min(extent - 1, Math.round((extent * value) / 1000));
  return {
    x: axis(bounds.x, bounds.width, x),
    y: axis(bounds.y, bounds.height, y),
  };
}
module.exports = { displayPixels, gridPixel };
