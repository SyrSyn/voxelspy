import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { cubeObj, cubeStlAscii } from "../../apps/cli/test/fixtures.ts";
import { cuboidStep } from "../../packages/importers/test/fixtures/step.fixture.ts";

const cli = fileURLToPath(
  new URL("../../apps/cli/dist/cli.js", import.meta.url),
);
assert.ok(
  statSync(cli, { throwIfNoEntry: false })?.isFile(),
  "Build the CLI with pnpm exec turbo run build --filter=@voxelspy/cli",
);

const { writeGltfContainer, writeThreeMfContainer } =
  await import("../../packages/importers/dist/export-containers.js");

const directory = mkdtempSync(join(tmpdir(), "voxelspy-geometry-"));
const observations = [];
const zUp = "right-handed-z-up";
const yUp = "right-handed-y-up";
const millimetres = ["--unit", "millimetre", "--axis", zUp];
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function fixture(name, source) {
  const path = join(directory, name);
  writeFileSync(path, source);
  return path;
}

function check(caseName, expectedExit, args, oracle, output = "json") {
  const run = spawnSync(
    process.execPath,
    [cli, ...args, ...(output === "json" ? ["--json"] : [])],
    {
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  assert.ifError(run.error);
  assert.equal(
    run.status,
    expectedExit,
    `${caseName}: ${run.stderr.replaceAll(directory, "<fixture>")}`,
  );
  const evidence = oracle(
    output === "json" ? JSON.parse(run.stdout) : run.stdout,
    run.stderr,
  );
  observations.push({ case: caseName, cliExit: run.status, ...evidence });
}

function near(actual, expected, limit) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= limit,
    `Expected ${expected} ± ${limit}, got ${actual}`,
  );
}

function nearTuple(actual, expected, limit) {
  assert.equal(actual.length, expected.length);
  expected.forEach((value, index) => near(actual[index], value, limit));
}

function extent({ name, path, frame, unit, axis, min, size, limit }) {
  check(
    name,
    0,
    ["measure", path, ...frame, "--kind", "bounding-extent"],
    (report) => {
      const { bounds, semantics } = report.result;
      assert.equal(semantics, "exact");
      assert.equal(report.model.provenance.sourceUnit, unit);
      assert.equal(report.model.provenance.sourceAxis, axis);
      nearTuple(bounds.min, min, limit);
      nearTuple(bounds.dimensionsMillimetres, size, limit);
      return {
        units: "mm",
        expectedMinimum: min,
        observedMinimum: bounds.min,
        expectedDimensions: size,
        observedDimensions: bounds.dimensionsMillimetres,
        numericalLimit: limit,
      };
    },
  );
}

function triangle(vertices) {
  return `${vertices.map((vertex) => `v ${vertex.join(" ")}`).join("\n")}\nf 1 2 3\n`;
}

function indexedBox(min, max) {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const vertices = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  const triangles = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [3, 7, 6],
    [3, 6, 2],
    [0, 4, 7],
    [0, 7, 3],
  ];
  return {
    vertexCount: vertices.length,
    triangleCount: triangles.length,
    forEachVertex(visit) {
      for (const vertex of vertices) visit(...vertex);
    },
    forEachTriangle(visit) {
      for (const triangle of triangles) visit(...triangle);
    },
  };
}

function placeX(distance) {
  const matrix = [...identity];
  matrix[12] = distance;
  return matrix;
}

const pairFrame = [
  "--first-unit",
  "millimetre",
  "--first-axis",
  zUp,
  "--second-unit",
  "millimetre",
  "--second-axis",
  zUp,
];

try {
  // The box is offset on every axis so an unannounced recenter cannot pass.
  const box = fixture("offset.stl", cubeStlAscii([5, 7, 11], [15, 27, 41]));
  extent({
    name: "STL caller-specified frame and offset bounds",
    path: box,
    frame: millimetres,
    unit: "millimetre",
    axis: zUp,
    min: [5, 7, 11],
    size: [10, 20, 30],
    limit: 1e-9,
  });

  // Y-up to Z-up is (x, y, z) -> (x, -z, y). Inches are 25.4 mm.
  const obj = fixture(
    "offset-inch-y-up.obj",
    cubeObj([5, 7, 11], [15, 27, 41]),
  );
  extent({
    name: "OBJ inch scale and Y-up rotation",
    path: obj,
    frame: ["--unit", "inch", "--axis", yUp],
    unit: "inch",
    axis: yUp,
    min: [127, -1041.4, 177.8],
    size: [254, 762, 508],
    limit: 1e-9,
  });

  // The container writers supply packaging only. Bounds/units are determined
  // independently from the literal vertices and each format's known frame.
  const gltfGeometry = indexedBox([0.125, 0.25, 0.5], [0.375, 0.75, 1.5]);
  for (const format of ["gltf", "glb"]) {
    const file = fixture(
      `offset.${format}`,
      writeGltfContainer(gltfGeometry, format === "glb", 65536),
    );
    extent({
      name: `${format} metre and Y-up convention`,
      path: file,
      frame: [],
      unit: "metre",
      axis: yUp,
      min: [125, -1500, 250],
      size: [250, 1000, 500],
      limit: 1e-9,
    });
  }
  const threeMfGeometry = indexedBox([5, 7, 11], [15, 27, 41]);
  const threeMf = fixture(
    "offset.3mf",
    writeThreeMfContainer(threeMfGeometry, "centimetre", 65536),
  );
  extent({
    name: "3MF centimetre declaration and Z-up",
    path: threeMf,
    frame: [],
    unit: "centimetre",
    axis: zUp,
    min: [50, 70, 110],
    size: [100, 200, 300],
    limit: 1e-9,
  });

  const step = fixture("offset-inch.stp", cuboidStep({ unit: "inch" }));
  extent({
    name: "STEP inch declaration preserved through tessellation",
    path: step,
    frame: ["--axis", zUp],
    unit: "inch",
    axis: zUp,
    min: [127, 177.8, 279.4],
    size: [254, 508, 762],
    limit: 0.0001,
  });

  check(
    "Point above box projects onto its top face",
    0,
    [
      "measure",
      box,
      ...millimetres,
      "--kind",
      "point-to-surface",
      "--point",
      "9,17,46",
    ],
    ({ result }) => {
      assert.equal(result.semantics, "exact");
      near(result.distanceMillimetres, 5, 1e-9);
      nearTuple(result.closestPointMillimetres, [9, 17, 41], 1e-9);
      return {
        expectedMillimetres: 5,
        observedMillimetres: result.distanceMillimetres,
      };
    },
  );

  // Plane x + z = 31 removes a 45-degree slice through the entire rectangle.
  // Its sides are 20 mm and 10*sqrt(2) mm; normal length does not matter.
  check(
    "Oblique section of offset box",
    0,
    [
      "section",
      box,
      ...millimetres,
      "--point",
      "10,17,21",
      "--normal",
      "2,0,2",
    ],
    ({ result }) => {
      assert.equal(result.loops.loopCount, 1);
      const [loop] = result.loops.loops;
      assert.equal(loop.closed, true);
      assert.equal(loop.area.available, true);
      const expectedArea = 20 * 10 * Math.SQRT2;
      const expectedPerimeter = 2 * (20 + 10 * Math.SQRT2);
      near(loop.area.absoluteSquareMillimetres, expectedArea, 1e-8);
      near(loop.perimeterMillimetres, expectedPerimeter, 1e-8);
      return {
        expectedAreaSquareMillimetres: expectedArea,
        observedAreaSquareMillimetres: loop.area.absoluteSquareMillimetres,
        expectedPerimeterMillimetres: expectedPerimeter,
        observedPerimeterMillimetres: loop.perimeterMillimetres,
      };
    },
  );

  // The taller top face is 3 mm above its counterpart, and no point
  // on either box's surface moves farther than 3 mm in the size change.
  const taller = fixture(
    "offset-taller.stl",
    cubeStlAscii([5, 7, 11], [15, 27, 44]),
  );
  const compareFrame = [
    "--baseline-unit",
    "millimetre",
    "--baseline-axis",
    zUp,
    "--candidate-unit",
    "millimetre",
    "--candidate-axis",
    zUp,
  ];
  for (const { name, candidate, maximum, exit } of [
    { name: "Identical box comparison", candidate: box, maximum: 0, exit: 0 },
    {
      name: "Taller revision exceeds deviation policy",
      candidate: taller,
      maximum: 3,
      exit: 1,
    },
  ]) {
    check(
      name,
      exit,
      [
        "compare",
        box,
        candidate,
        ...compareFrame,
        "--tolerance",
        "0.1",
        "--max-deviation",
        "2",
      ],
      ({ result }) => {
        assert.equal(result.outcome.state, "complete");
        assert.equal(result.outcome.semantics, "approximate");
        const metric = result.outcome.metrics.find(
          (metric) => metric.id === "surface.maximum-distance",
        );
        assert.equal(metric.unit, "millimetre");
        near(metric.value, maximum, 1e-9);
        return {
          expectedSampledMaximumMillimetres: maximum,
          sampledMaximumMillimetres: metric.value,
        };
      },
    );
  }

  for (const { shift, state, exit, distance } of [
    { shift: 15, state: "clear", exit: 0, distance: 5 },
    { shift: 11, state: "tight", exit: 1, distance: 1 },
    { shift: 9, state: "interfering", exit: 1 },
  ]) {
    const placement = placeX(shift);
    check(
      `Rigid placement ${shift} mm classification`,
      exit,
      [
        "clearance",
        box,
        box,
        ...pairFrame,
        "--clearance",
        "2",
        "--second-transform",
        placement.join(","),
      ],
      ({ result, second }) => {
        assert.equal(result.state, state);
        assert.deepEqual(second.modelToComparison, placement);
        if (distance === undefined)
          assert.ok(result.interference.detectedPairCount > 0);
        else {
          near(result.minimumDistanceMillimetres, distance, 1e-9);
          assert.equal(result.interference.detectedPairCount, 0);
        }
        return {
          state,
          trianglePairCount: result.interference.detectedPairCount,
          sampledMillimetres: result.minimumDistanceMillimetres,
        };
      },
    );
  }

  // Any two points on these parallel planes are >=0.25 mm apart. Their
  // XY projections overlap at (14, -0.1), so true clearance equals 0.25 mm.
  // That overlap contains none of either triangle's sampled vertices/centroids.
  const first = fixture(
    "coarse-a.obj",
    triangle([
      [0, 0, 0],
      [20, 0, 0],
      [0, -1, 0],
    ]),
  );
  const second = fixture(
    "coarse-b.obj",
    triangle([
      [13, -5, 0.25],
      [13, 15, 0.25],
      [33, 15, 0.25],
    ]),
  );
  check(
    "Known clearance miss is prominently labeled",
    0,
    ["clearance", first, second, ...pairFrame, "--clearance", "0.5"],
    ({ result }) => {
      assert.equal(result.state, "clear");
      assert.equal(result.semantics, "approximate");
      assert.ok(result.minimumDistanceMillimetres > 0.5);
      assert.equal(result.interference.detectedPairCount, 0);
      const spacing = result.uncertainty.parameters.maxSampleSpacingMillimetres;
      assert.ok(spacing > 0.5);
      assert.equal(result.uncertainty.parameters.undersampled, true);
      assert.ok(
        result.warnings.some(
          (warning) => warning.code === "clearance.undersampled",
        ),
      );
      return {
        trueMillimetres: 0.25,
        desiredMillimetres: 0.5,
        sampledMillimetres: result.minimumDistanceMillimetres,
        spacingBoundMillimetres: spacing,
      };
    },
  );

  const missed = [
    "clearance",
    first,
    second,
    ...pairFrame,
    "--clearance",
    "0.5",
    "--require-clearance-bound",
  ];
  const sarif = join(directory, "bound.sarif");
  const markdown = join(directory, "bound.md");
  check(
    "Opt-in guard prevents passing a known sampling miss",
    2,
    [...missed, "--sarif", sarif, "--markdown", markdown],
    ({ result, boundPolicy }) => {
      assert.equal(result.state, "clear");
      assert.deepEqual(boundPolicy, {
        outcome: "insufficient-evidence",
        lowerEstimateMillimetres: 0,
      });
      const [run] = JSON.parse(readFileSync(sarif, "utf8")).runs;
      assert.ok(
        run.results.some(
          (finding) => finding.ruleId === "indeterminate-analysis",
        ),
      );
      assert.match(readFileSync(markdown, "utf8"), /indeterminate/i);
      return {
        outcome: boundPolicy.outcome,
        lowerEstimateMillimetres: boundPolicy.lowerEstimateMillimetres,
      };
    },
  );
  check(
    "Insufficient evidence can be promoted to a pipeline failure",
    1,
    [...missed, "--fail-on-indeterminate"],
    ({ boundPolicy }) => {
      assert.equal(boundPolicy.outcome, "insufficient-evidence");
      return { outcome: boundPolicy.outcome };
    },
  );
  check(
    "Contradictory bound and allow-tight policies refuse before analysis",
    3,
    [...missed, "--allow-tight"],
    (_stdout, stderr) => {
      assert.match(stderr, /cannot be used with --allow-tight/);
      return { classification: "usage error" };
    },
    "text",
  );

  const strictPlacement = (distance) => [
    "clearance",
    box,
    box,
    ...pairFrame,
    "--clearance",
    "2",
    "--require-clearance-bound",
    "--second-transform",
    placeX(distance).join(","),
  ];
  check(
    "Conservative estimate supports an ample mesh gap",
    0,
    strictPlacement(50),
    ({ result, boundPolicy }) => {
      assert.equal(boundPolicy.outcome, "supported");
      near(result.minimumDistanceMillimetres, 40, 1e-9);
      near(
        boundPolicy.lowerEstimateMillimetres,
        40 - (2 / 3) * Math.hypot(20, 30),
        1e-9,
      );
      return {
        outcome: boundPolicy.outcome,
        lowerEstimateMillimetres: boundPolicy.lowerEstimateMillimetres,
      };
    },
  );
  check(
    "A sampled tight gap still fails definitively",
    1,
    strictPlacement(11),
    ({ result, boundPolicy }) => {
      assert.equal(result.state, "tight");
      assert.equal(boundPolicy.outcome, "violation-observed");
      return { outcome: boundPolicy.outcome };
    },
  );

  check(
    "Budget exhaustion remains indeterminate",
    2,
    [
      "clearance",
      box,
      box,
      ...pairFrame,
      "--clearance",
      "2",
      "--max-work-units",
      "1",
    ],
    ({ result }) => {
      assert.equal(result.state, "indeterminate");
      assert.equal(Object.hasOwn(result, "minimumDistanceMillimetres"), false);
      return { state: result.state };
    },
  );

  check(
    "Invalid source interpretation stays an input error",
    3,
    ["measure", obj, "--kind", "bounding-extent"],
    (_stdout, stderr) => {
      assert.match(stderr, /needs-input|unit|axis/i);
      return { classification: "invalid input" };
    },
    "text",
  );

  console.log(
    JSON.stringify(
      {
        evidenceVersion: 1,
        fixtureOrigin: "original synthetic geometry",
        cases: observations,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
