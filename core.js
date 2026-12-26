(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.TraceSeedCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cryptoApi() {
    if (typeof globalThis !== "undefined" && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    if (typeof require === "function") {
      try { return require("node:crypto").webcrypto; } catch (_) {}
    }
    throw new Error("Web Crypto is not available in this environment.");
  }

  function stableStringify(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stableStringify(value[key]);
    }).join(",") + "}";
  }

  function toHex(buffer) {
    return Array.from(new Uint8Array(buffer)).map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    }).join("");
  }

  function fromBase64(value) {
    var binary = typeof atob === "function"
      ? atob(value)
      : Buffer.from(value, "base64").toString("binary");
    return Uint8Array.from(binary, function (char) { return char.charCodeAt(0); });
  }

  function toBase64(value) {
    var bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
    var binary = Array.from(bytes).map(function (byte) { return String.fromCharCode(byte); }).join("");
    return typeof btoa === "function" ? btoa(binary) : Buffer.from(binary, "binary").toString("base64");
  }

  async function sha256Hex(value) {
    var data = typeof value === "string" ? new TextEncoder().encode(value) : value;
    return toHex(await cryptoApi().subtle.digest("SHA-256", data));
  }

  function validateManifest(manifest) {
    var errors = [];
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
      return { valid:false, errors:["Manifest must be a JSON object."] };
    }
    if (manifest.schema !== "traceseed.provenance") errors.push("Unsupported or missing schema identifier.");
    if (manifest.version !== 1) errors.push("Unsupported manifest version; expected version 1.");
    if (!Array.isArray(manifest.artifacts)) errors.push("artifacts must be an array.");
    if (!Array.isArray(manifest.transformations)) errors.push("transformations must be an array.");
    if (!Array.isArray(manifest.events)) errors.push("events must be an array.");
    if (errors.length) return { valid:false, errors:errors };

    var ids = new Set();
    manifest.artifacts.forEach(function (artifact, index) {
      if (!artifact || typeof artifact !== "object") { errors.push("Artifact " + index + " is not an object."); return; }
      if (typeof artifact.id !== "string" || !artifact.id.trim()) errors.push("Artifact " + index + " has no id.");
      else if (ids.has(artifact.id)) errors.push("Duplicate artifact id: " + artifact.id);
      else ids.add(artifact.id);
      if (typeof artifact.name !== "string" || !artifact.name.trim()) errors.push("Artifact " + index + " has no name.");
      if (artifact.sha256 && !/^[a-f0-9]{64}$/i.test(artifact.sha256)) errors.push("Artifact " + (artifact.id || index) + " has an invalid SHA-256 digest.");
      if (artifact.sizeBytes != null && (!Number.isSafeInteger(artifact.sizeBytes) || artifact.sizeBytes < 0)) errors.push("Artifact " + (artifact.id || index) + " has an invalid size.");
    });

    var graph = new Map();
    manifest.artifacts.forEach(function (artifact) { if (artifact && artifact.id) graph.set(artifact.id, []); });
    manifest.transformations.forEach(function (transform, index) {
      if (!transform || typeof transform !== "object") { errors.push("Transformation " + index + " is not an object."); return; }
      if (typeof transform.id !== "string" || !transform.id.trim()) errors.push("Transformation " + index + " has no id.");
      if (!Array.isArray(transform.inputIds) || transform.inputIds.length === 0) errors.push("Transformation " + (transform.id || index) + " needs at least one input artifact.");
      if (typeof transform.outputId !== "string") errors.push("Transformation " + (transform.id || index) + " needs one output artifact.");
      var outputExists = ids.has(transform.outputId);
      if (!outputExists) errors.push("Transformation " + (transform.id || index) + " references a missing output artifact.");
      (transform.inputIds || []).forEach(function (inputId) {
        if (!ids.has(inputId)) errors.push("Transformation " + (transform.id || index) + " references missing input " + inputId + ".");
        if (graph.has(inputId) && outputExists) graph.get(inputId).push(transform.outputId);
      });
      if ((transform.inputIds || []).includes(transform.outputId)) errors.push("Transformation " + (transform.id || index) + " cannot use its output as an input.");
    });

    var visiting = new Set(), visited = new Set();
    function visit(id) {
      if (visiting.has(id)) return true;
      if (visited.has(id)) return false;
      visiting.add(id);
      var children = graph.get(id) || [];
      for (var i = 0; i < children.length; i++) if (visit(children[i])) return true;
      visiting.delete(id);
      visited.add(id);
      return false;
    }
    graph.forEach(function (_, id) {
      if (!visited.has(id) && visit(id)) errors.push("Transformation lineage contains a cycle.");
    });

    var eventIds = new Set();
    manifest.events.forEach(function (event, index) {
      if (!event || typeof event !== "object") errors.push("Event " + index + " is not an object.");
      else {
        if (typeof event.hash !== "string" || !/^[a-f0-9]{64}$/i.test(event.hash)) errors.push("Event " + index + " has an invalid event hash.");
        if (event.id && eventIds.has(event.id)) errors.push("Duplicate event id: " + event.id);
        if (event.id) eventIds.add(event.id);
      }
    });
    if (manifest.signature && (!manifest.signature.publicKeySpki || !manifest.signature.signature || manifest.signature.algorithm !== "ECDSA-P256-SHA256")) {
      errors.push("Signature metadata is incomplete or uses an unsupported algorithm.");
    }
    return { valid:errors.length === 0, errors:errors };
  }

  async function verifyEventChain(events) {
    if (!Array.isArray(events)) return { valid:false, checked:0, errors:["Event log is not an array."] };
    var previousHash = "GENESIS";
    var errors = [];
    for (var index = 0; index < events.length; index++) {
      var event = events[index];
      var payload = {
        id:event.id,
        sequence:event.sequence,
        occurredAt:event.occurredAt,
        type:event.type,
        data:event.data,
        previousHash:event.previousHash
      };
      if (event.previousHash !== previousHash) errors.push("Event " + (index + 1) + " has a broken previous-hash link.");
      var expected = await sha256Hex(stableStringify(payload));
      if (event.hash !== expected) errors.push("Event " + (index + 1) + " hash does not match its contents.");
      previousHash = event.hash;
    }
    return { valid:errors.length === 0, checked:events.length, errors:errors };
  }

  async function createChainedEvent(events, type, data, idFactory) {
    var list = Array.isArray(events) ? events : [];
    var previousHash = list.length ? list[list.length - 1].hash : "GENESIS";
    var payload = {
      id:(idFactory || function () { return "evt-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8); })(),
      sequence:list.length + 1,
      occurredAt:new Date().toISOString(),
      type:type,
      data:data,
      previousHash:previousHash
    };
    payload.hash = await sha256Hex(stableStringify(payload));
    return payload;
  }

  return {
    stableStringify:stableStringify,
    sha256Hex:sha256Hex,
    toBase64:toBase64,
    fromBase64:fromBase64,
    validateManifest:validateManifest,
    verifyEventChain:verifyEventChain,
    createChainedEvent:createChainedEvent
  };
});
