const test = require("node:test");
const assert = require("node:assert/strict");
const { Guard } = require("../app/controls/guard");
const { Pointer } = require("../app/pointer");
const { windowsClick } = require("../app/input-guard");
const { displayPixels, gridPixel } = require("../app/desktop-geometry");
const desktop = { x: 0, y: 0, width: 2560, height: 1440 };

test("Windows uses the physical monitor once, not a rounded DIP rectangle", () => {
  const d = {
    scaleFactor: 1.5,
    bounds: { x: 0, y: 0, width: 1707, height: 960 },
  };
  const screen = { dipToScreenRect: () => ({ ...desktop, width: 2561 }) };
  const real = displayPixels(screen, { monitorPixels: () => desktop }, d);
  assert.deepEqual(real, desktop);
  assert.deepEqual(gridPixel(real, { x: 790, y: 10 }), { x: 2022, y: 14 });
  assert.deepEqual(gridPixel(real, { x: 1000, y: 1000 }), { x: 2559, y: 1439 });
  assert.throws(() =>
    displayPixels(
      screen,
      { monitorPixels: () => ({ ...desktop, x: 2500 }) },
      d,
    ),
  );
  assert.throws(() => gridPixel(real, { x: -0.01, y: 3 }));
  assert.throws(() => gridPixel(real, { x: NaN, y: 30 }));
});
test("the encoded Windows move reaches the same pixel at fractional scale, including both edges", () => {
  const { width, height } = desktop;
  for (let x = 0; x <= 1000; x += 10) {
    for (let y = 0; y <= 1000; y += 10) {
      const target = gridPixel(desktop, { x, y });
      const event = windowsClick(target, [0, 0, width, height], 2, 1);
      const actualX = Math.floor((event.readInt32LE(8) * width) / 65536);
      const actualY = Math.floor((event.readInt32LE(12) * height) / 65536);
      assert.equal(
        actualX,
        Math.min(width - 1, Math.round((x * width) / 1000)),
      );
      assert.equal(
        actualY,
        Math.min(height - 1, Math.round((y * height) / 1000)),
      );
    }
  }
});
test("a secondary monitor left and above the primary never spills onto a neighbour", () => {
  const b = { x: -1920, y: -160, width: 1920, height: 1080 };
  assert.deepEqual(gridPixel(b, { x: 500, y: 500 }), { x: -960, y: 380 });
  assert.deepEqual(gridPixel(b, { x: 1000, y: 1000 }), { x: -1, y: 919 });
  assert.deepEqual(gridPixel(b, { x: 0, y: 0 }), { x: -1920, y: -160 });
});
test("the Windows pointer reaches the target and returns to an odd physical pixel", async () => {
  const home = { x: 2001, y: 431 };
  let cursor = home;
  const clicks = [];
  const pointer = new Pointer({
    driver: {
      move: (p) => {
        cursor = p;
      },
    },
    cursor: () => cursor,
    delay: async () => {},
  });
  await pointer.borrow(
    gridPixel(desktop, { x: 790, y: 10 }),
    async () => {},
    (p) => clicks.push(p),
  );
  assert.deepEqual(clicks, [{ x: 2022, y: 14 }]);
  assert.deepEqual(cursor, home);
});
function fakeGuard(items, match = true) {
  const access = {
    run: async (name) => {
      if (name === "snapshot") return { window: "w", controls: items };
      if (name === "matches") return match;
      throw Error("unexpected input");
    },
    close() {},
  };
  return new Guard({
    access,
    precisePointing: true,
    bounds: () => desktop,
    read: async () => "frame",
    patchMatches: () => true,
  });
}
const target = {
  name: "设置",
  role: "button",
  id: "settings",
  x: 1250,
  y: 700,
  width: 60,
  height: 40,
};
test("label and Windows hit test use the same floored pixel on odd rectangles", async () => {
  for (const [x, y] of [
    [1249, 701],
    [0, 0],
    [2426, 1301],
    [123.75, 98.25],
  ]) {
    const g = fakeGuard([{ ...target, x, y, width: 61, height: 41 }]);
    const expected = { x: Math.floor(x + 61 / 2), y: Math.floor(y + 41 / 2) };
    let marked;
    g.showLabel = (step) => {
      marked = step;
    };
    assert.equal(await g.point("指出设置按钮"), true);
    assert.deepEqual(gridPixel(desktop, marked), expected);
  }
  const stale = fakeGuard([target], false);
  stale.showLabel = () => assert.fail("stale target was marked");
  assert.equal(await stale.point("指出设置按钮"), false);
});
