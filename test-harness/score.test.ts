import { test } from "node:test";
import * as assert from "node:assert/strict";
import { computeScore, TestResults } from "./score";

// A run that earns every point: 20 install + 15 load + 15 activate +
// 5 schema + 25 tests + 20 audit, with no changelog/screenshots penalty.
function fullMarks(): TestResults {
  return {
    installs: true,
    loads: true,
    activates: true,
    detectedProviders: [],
    hasSchema: true,
    hasOwnTests: true,
    ownTestsPass: true,
    auditCritical: 0,
    auditHigh: 0,
    auditModerate: 0,
    hasInstallScripts: false,
    hasChangelog: true,
    hasScreenshots: true,
    heldBackCoreDeps: [],
    olderMajorCoreDeps: [],
    legacyDeps: [],
    bundledPlugins: [],
    plotterExtension: { registered: false, keyword: false, problems: [] },
  };
}

test("no held-back deps leaves score and badges unchanged", () => {
  const { composite, badges } = computeScore(fullMarks());
  assert.equal(composite, 100);
  assert.ok(!badges.includes("holds-back-core-deps"));
});

test("held-back core dep costs 80 and adds the badge", () => {
  const results = fullMarks();
  results.heldBackCoreDeps = [
    { pkg: "@signalk/server-api", declared: "~2.9.0", latest: "2.30.0" },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 20);
  assert.ok(badges.includes("holds-back-core-deps"));
});

test("older core major adds an informational badge only", () => {
  const results = fullMarks();
  results.olderMajorCoreDeps = [
    { pkg: "@canboat/ts-pgns", declared: "^1.11.9", latest: "5.0.0" },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 100);
  assert.ok(badges.includes("older-core-major"));
});

test("penalty is flat, not per package", () => {
  const results = fullMarks();
  results.heldBackCoreDeps = [
    { pkg: "@signalk/server-api", declared: "~2.9.0", latest: "2.30.0" },
    { pkg: "@canboat/canboatjs", declared: "3.1.0", latest: "3.20.0" },
  ];
  assert.equal(computeScore(results).composite, 20);
});

test("composite clamps at 0 for low-scoring held-back plugins", () => {
  const results = fullMarks();
  results.loads = false;
  results.activates = false;
  results.hasSchema = false;
  results.hasOwnTests = false;
  results.ownTestsPass = false;
  results.auditCritical = 1;
  results.hasChangelog = false;
  results.hasScreenshots = false;
  results.heldBackCoreDeps = [
    { pkg: "@signalk/server-api", declared: "2.9.0", latest: "2.30.0" },
  ];
  assert.equal(computeScore(results).composite, 0);
});

test("no legacy deps leaves score and badges unchanged", () => {
  const { composite, badges } = computeScore(fullMarks());
  assert.equal(composite, 100);
  assert.ok(!badges.includes("legacy-baconjs"));
  assert.ok(!badges.includes("legacy-react"));
});

test("legacy baconjs costs 15 and adds its badge", () => {
  const results = fullMarks();
  results.legacyDeps = [{ pkg: "baconjs", found: "^0.7.88", required: ">=3" }];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 85);
  assert.ok(badges.includes("legacy-baconjs"));
  assert.ok(!badges.includes("legacy-react"));
});

test("legacy React costs 15 and adds its badge", () => {
  const results = fullMarks();
  results.legacyDeps = [{ pkg: "react", found: "16", required: ">=19" }];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 85);
  assert.ok(badges.includes("legacy-react"));
});

test("legacy baconjs and React stack to 30", () => {
  const results = fullMarks();
  results.legacyDeps = [
    { pkg: "baconjs", found: "^0.7.88", required: ">=3" },
    { pkg: "react", found: "16", required: ">=19" },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 70);
  assert.ok(badges.includes("legacy-baconjs"));
  assert.ok(badges.includes("legacy-react"));
});

test("legacy penalty is per library, not per entry", () => {
  const results = fullMarks();
  results.legacyDeps = [
    { pkg: "baconjs", found: "^0.7.88", required: ">=3" },
    { pkg: "baconjs", found: "^1.0.1", required: ">=3" },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 85);
  assert.equal(badges.filter((b) => b === "legacy-baconjs").length, 1);
});

test("legacy deps do not apply to a broken install", () => {
  const results = fullMarks();
  results.installs = false;
  results.legacyDeps = [{ pkg: "react", found: "16", required: ">=19" }];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 0);
  assert.deepEqual(badges, ["broken"]);
});

test("a bundled App Store plugin costs 30 and adds its badge", () => {
  const results = fullMarks();
  results.bundledPlugins = [
    {
      pkg: "@signalk/tracks-plugin",
      declared: "^2.0.2",
      field: "dependencies",
    },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 70);
  assert.ok(badges.includes("bundles-plugins"));
});

test("bundled plugin penalty applies once, however many are bundled", () => {
  const results = fullMarks();
  results.bundledPlugins = [
    { pkg: "sk-ais-status-plugin", declared: "^1.0.0", field: "dependencies" },
    {
      pkg: "@halos-org/skip-freeboard-panel",
      declared: "^1.0.0",
      field: "dependencies",
    },
  ];
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 70);
  assert.equal(badges.filter((b) => b === "bundles-plugins").length, 1);
});

test("a plotter extension with keyword and valid manifest keeps full marks", () => {
  const results = fullMarks();
  results.plotterExtension = { registered: true, keyword: true, problems: [] };
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 100);
  assert.ok(badges.includes("plotter-extension"));
});

test("a plotter extension without its keyword costs 10", () => {
  const results = fullMarks();
  results.plotterExtension = { registered: true, keyword: false, problems: [] };
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 90);
  assert.ok(badges.includes("missing-plotter-keyword"));
});

test("an invalid plotter manifest costs 10, on top of a missing keyword", () => {
  const results = fullMarks();
  results.plotterExtension = {
    registered: true,
    keyword: false,
    problems: ["poi: manifest contributes nothing"],
  };
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 80);
  assert.ok(badges.includes("invalid-plotter-manifest"));
});

test("plotter checks do not apply to plugins that register no extension", () => {
  const results = fullMarks();
  results.plotterExtension = { registered: false, keyword: false, problems: [] };
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 100);
  assert.ok(!badges.includes("plotter-extension"));
});

test("a webapp gets the load, activate and schema tiers as not applicable", () => {
  const results = fullMarks();
  results.webapp = true;
  results.loads = false;
  results.activates = false;
  results.hasSchema = false;
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 100);
  assert.ok(badges.includes("webapp"));
  assert.ok(!badges.includes("loads"));
  assert.ok(!badges.includes("activates"));
});

test("a webapp that fails to install still scores 0", () => {
  const results = fullMarks();
  results.webapp = true;
  results.installs = false;
  const { composite, badges } = computeScore(results);
  assert.equal(composite, 0);
  assert.deepEqual(badges, ["broken"]);
});
