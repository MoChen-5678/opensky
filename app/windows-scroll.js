// Windows wheel notches are signed multiples of 120. Send only wheel events,
// without a mouse button transition or a click to focus the destination.
function wheelEvents(dy) {
  if (!Number.isInteger(dy) || !dy || Math.abs(dy) > 3000)
    throw Error("Invalid scroll amount");
  const units = 120;
  const count = Math.max(1, Math.round(Math.abs(dy) / units));
  const data = Buffer.alloc(40 * count);
  for (let i = 0; i < count; i++) {
    data.writeInt32LE(-Math.sign(dy) * units, 40 * i + 16);
    data.writeUInt32LE(0x0800, 40 * i + 20); // MOUSEEVENTF_WHEEL
  }
  return data;
}

function changed() {
  throw Error("Paused · The target changed. Ask again.");
}
function same(a, b) {
  return a.x === b.x && a.y === b.y;
}
const inside = (rect, p) =>
  p.x >= rect.x &&
  p.x < rect.x + rect.width &&
  p.y >= rect.y &&
  p.y < rect.y + rect.height;

function wheelPoint({
  client,
  display,
  cursor,
  explicit,
  covered,
  scale = 1,
  owns,
}) {
  if (!client || !display || client.width <= 0 || client.height <= 0) changed();
  const visible = (p) => inside(display, p) && inside(client, p) && owns(p);
  if (explicit) {
    // A model-named pane may never be silently changed to a different one.
    if (!visible(explicit)) changed();
    return explicit;
  }
  // Respect a pointer inside the document, including a nested scrolling pane.
  // The cursor left on the microphone, browser tabs or a title bar is not a
  // meaningful scroll target. Use the visible body of the foreground client.
  const header = Math.min(100 * scale, client.height * 0.18);
  if (
    !covered &&
    cursor.y >= client.y + header &&
    cursor.y <
      client.y + client.height - Math.min(16 * scale, client.height * 0.05) &&
    visible(cursor)
  )
    return cursor;
  const left = Math.max(display.x, client.x);
  const top = Math.max(display.y, client.y + header);
  const right = Math.min(display.x + display.width, client.x + client.width);
  const bottom = Math.min(display.y + display.height, client.y + client.height);
  if (right <= left || bottom <= top) changed();
  const center = {
    x: Math.floor((left + right) / 2),
    y: Math.floor((top + bottom) / 2),
  };
  if (!visible(center)) changed();
  return center;
}

async function scrollWindows({
  driver,
  pointer,
  window,
  check,
  dy,
  display,
  explicit,
  covered,
  scale,
}) {
  const owns = (point) => driver.windowAtPixels(point) === window;
  const guard = async () => {
    await check();
    if (!window || driver.active() !== window || driver.passing?.(window))
      changed();
  };
  await pointer.free(guard);
  const cursor = driver.cursorPixels();
  const client = driver.clientPixels(window);
  const point = wheelPoint({
    client,
    display,
    cursor,
    explicit,
    covered,
    scale,
    owns,
  });
  const send = async () => {
    await guard();
    const now = driver.clientPixels(window);
    if (
      !now ||
      !same(now, client) ||
      client.width !== now.width ||
      client.height !== now.height ||
      !same(driver.cursorPixels(), point) ||
      !owns(point) ||
      driver.pressing?.() ||
      driver.typing?.()
    )
      changed();
    await driver.scroll(dy);
  };
  if (same(point, cursor)) return send();
  await pointer.borrow(point, guard, send);
}
module.exports = { wheelEvents, wheelPoint, scrollWindows };
