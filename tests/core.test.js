"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

function baseManifest() {
  return {
    schema:"traceseed.provenance",
    version:1,
    createdAt:"2026-01-01T00:00:00.000Z",
    artifacts:[
      {id:"a",name:"source.txt",mediaType:"text/plain",sizeBytes:10,sha256:"a".repeat(64)},
      {id:"b",name:"derived.txt",mediaType:"text/plain",sizeBytes:12,sha256:"b".repeat(64)}
    ],
    transformations:[
      {id:"t1",name:"Normalise text",tool:"TraceSeed",inputIds:["a"],outputId:"b",occurredAt:"2026-01-01T00:01:00.000Z",parameters:{}}
    ],
    events:[]
  };
}

test("canonical JSON sorts object keys recursively", () => {
  assert.equal(Core.stableStringify({z:1,a:{y:2,b:3}}), '{"a":{"b":3,"y":2},"z":1}');
});

test("SHA-256 returns a 64-character lowercase digest", async () => {
  assert.equal(await Core.sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("valid provenance manifest passes validation", () => {
  const result = Core.validateManifest(baseManifest());
  assert.equal(result.valid,true,result.errors.join("; "));
});

test("manifest rejects a missing transform input", () => {
  const manifest = baseManifest();
  manifest.transformations[0].inputIds = ["missing"];
  const result = Core.validateManifest(manifest);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(error => error.includes("missing input")));
});

test("manifest rejects lineage cycles", () => {
  const manifest = baseManifest();
  manifest.transformations.push({
    id:"t2",name:"Reverse",tool:"TraceSeed",inputIds:["b"],outputId:"a",occurredAt:"2026-01-01T00:02:00.000Z",parameters:{}
  });
  const result = Core.validateManifest(manifest);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(error => error.includes("cycle")));
});

test("event chain detects altered event payloads", async () => {
  const first = await Core.createChainedEvent([], "artifact.imported", {artifactId:"a"}, () => "e1");
  const second = await Core.createChainedEvent([first], "transform.recorded", {transformId:"t1"}, () => "e2");
  const good = await Core.verifyEventChain([first,second]);
  assert.equal(good.valid,true,good.errors.join("; "));
  second.data.transformId = "tampered";
  const bad = await Core.verifyEventChain([first,second]);
  assert.equal(bad.valid,false);
});

test("event chain detects removed or reordered history", async () => {
  const first = await Core.createChainedEvent([], "one", {}, () => "e1");
  const second = await Core.createChainedEvent([first], "two", {}, () => "e2");
  const result = await Core.verifyEventChain([second,first]);
  assert.equal(result.valid,false);
});

test("ECDSA P-256 signatures verify the manifest payload and reject changes", async () => {
  const { webcrypto } = require("node:crypto");
  const pair = await webcrypto.subtle.generateKey({ name:"ECDSA", namedCurve:"P-256" }, false, ["sign","verify"]);
  const publicKey = await webcrypto.subtle.exportKey("spki", pair.publicKey);
  const payload = Core.stableStringify(baseManifest());
  const signature = await webcrypto.subtle.sign({ name:"ECDSA", hash:"SHA-256" }, pair.privateKey, new TextEncoder().encode(payload));
  const imported = await webcrypto.subtle.importKey("spki", publicKey, { name:"ECDSA", namedCurve:"P-256" }, true, ["verify"]);
  assert.equal(pair.privateKey.extractable, false);
  assert.equal(await webcrypto.subtle.verify({ name:"ECDSA", hash:"SHA-256" }, imported, signature, new TextEncoder().encode(payload)), true);
  assert.equal(await webcrypto.subtle.verify({ name:"ECDSA", hash:"SHA-256" }, imported, signature, new TextEncoder().encode(payload + " ")), false);
});
