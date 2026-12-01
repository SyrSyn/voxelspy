import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  cubeStlAscii,
  cubeStlWithDegenerateTriangle,
} from "../../apps/cli/test/fixtures.ts";
import { cuboidStep } from "../../packages/importers/test/fixtures/step.fixture.ts";

const destination = process.argv[2];
if (!destination || process.argv.length !== 3) {
  console.error(
    "Usage: node docs/qualification/device-fixtures.mjs NEW_DIRECTORY",
  );
  process.exitCode = 2;
} else {
  const fixtures = {
    "cube-10mm.stl": cubeStlAscii([0, 0, 0], [10, 10, 10]),
    "cube-revision.stl": cubeStlAscii([0, 0, 0], [10, 10, 13]),
    "cube-gap-5mm.stl": cubeStlAscii([15, 0, 0], [25, 10, 10]),
    "cube-degenerate.stl": cubeStlWithDegenerateTriangle(
      [0, 0, 0],
      [10, 10, 10],
    ),
    "crossing-triangles.stl": `solid crossing
facet normal 0 0 0
outer loop
vertex 0 0 0
vertex 4 0 0
vertex 0 4 0
endloop
endfacet
facet normal 0 0 0
outer loop
vertex 1 1 -1
vertex 1 1 1
vertex 3 1 0
endloop
endfacet
endsolid crossing
`,
    "cuboid-embedded-inch.stp": cuboidStep({ unit: "inch" }),
  };
  mkdirSync(destination, { mode: 0o700 });
  const checksums = [];
  for (const [name, content] of Object.entries(fixtures)) {
    writeFileSync(join(destination, name), content, { flag: "wx" });
    checksums.push(
      `${createHash("sha256").update(content).digest("hex")}  ${name}`,
    );
  }
  writeFileSync(join(destination, "SHA256SUMS"), checksums.join("\n") + "\n", {
    flag: "wx",
  });
}
