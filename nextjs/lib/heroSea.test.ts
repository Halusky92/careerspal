import assert from "node:assert/strict";
import test from "node:test";
import { COASTAL_PORTS, seaPath } from "./heroSea.ts";

test("sailing from California to Japan leaves the left edge and reappears on the right", () => {
  const path = seaPath("San Francisco", "Japan");
  const jump = path.findIndex((point) => point.jump);
  assert.ok(jump > 0);
  assert.equal(path[jump - 1].x, 0);
  assert.equal(path[jump].x, 1000);
});

test("the sea route goes around the continents", () => {
  const india = seaPath("London", "India");
  assert.ok(india.some((point) => point.y > 350));
  assert.equal(india.some((point) => point.jump), false);
  const miami = seaPath("San Francisco", "Miami");
  assert.ok(miami.some((point) => point.y > 400));
  const france = seaPath("Spain", "France");
  assert.ok(france.every((point) => point.x < 520));
});

test("every coastal port is reachable by sea from San Francisco", () => {
  for (const port of COASTAL_PORTS) {
    const path = seaPath("San Francisco", port);
    const home = seaPath(port, port)[0];
    assert.ok(path.length > 1 || port === "San Francisco", port);
    assert.equal(path[path.length - 1]?.x, home?.x, port);
    assert.equal(path[path.length - 1]?.y, home?.y, port);
  }
});
