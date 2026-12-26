"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const core = fs.readFileSync("core.js", "utf8");

test("application scripts are loaded in dependency order", () => {
  assert.ok(html.indexOf('src="core.js"') >= 0);
  assert.ok(html.indexOf('src="core.js"') < html.indexOf('src="app.js"'));
});

test("main workflow controls are present", () => {
  for (const id of [
    "fileInput","recordTransformButton","exportTop","signExportButton",
    "transformDialog","transformForm","transformInputs","transformOutput",
    "manifestImportInput","manifestVerifyInput","verifyArtifactInput",
    "importManifestButton","verifyManifestButton","resultDialog"
  ]) {
    assert.ok(html.includes('id="' + id + '"'), "Missing HTML control: " + id);
  }
});

test("all static app element references resolve to HTML controls", () => {
  const dynamicIds = new Set(["recordFromSelected","verifySelectedFile"]);
  const refs = Array.from(app.matchAll(/\\$\\("([^"]+)"\\)/g)).map(match => match[1]);
  const missing = Array.from(new Set(refs)).filter(id => !dynamicIds.has(id) && !html.includes('id="' + id + '"'));
  assert.deepEqual(missing, []);
});

test("browser application and shared core parse as JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(app, { filename:"app.js" }));
  assert.doesNotThrow(() => new vm.Script(core, { filename:"core.js" }));
});

test("demo graph is explicitly labelled synthetic and imported data is local", () => {
  assert.match(html, /DEMO DATASET/);
  assert.match(app, /File contents are not uploaded/);
  assert.match(app, /Synthetic demonstration node/);
});
