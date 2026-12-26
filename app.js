(function () {
  "use strict";

  var COLORS = {
    source: "#40d88a",
    transform: "#b34bd4",
    derived: "#49c5d8",
    delivery: "#ee5b67",
    evidence: "#e5c44f"
  };

  var files = [
    { id:"f01", name:"field_recording.wav", kind:"source", group:"audio", mime:"audio/wav", size:24800000, date:"2026-12-04 09:14", sha:"8a4f2d7a9b3f1b42d9c7e88a2d771f0c", description:"Original field recording supplied as the starting artefact for the audio research chain.", x:330, y:260, parent:null, status:"Original" },
    { id:"f02", name:"field_recording_clean.wav", kind:"derived", group:"audio", mime:"audio/wav", size:22100000, date:"2026-12-04 09:26", sha:"4cc81b7e22a0d4b4a60f251a60a3e4ce", description:"Cleaned audio master produced from the original field recording.", x:800, y:250, parent:"f01", status:"Derived" },
    { id:"f03", name:"transcript_v1.srt", kind:"derived", group:"audio", mime:"text/srt", size:48200, date:"2026-12-04 09:33", sha:"6f3e2d8c1a7b0f443b2c9d88e5a77f10", description:"First subtitle transcript generated from the cleaned recording.", x:1230, y:300, parent:"f02", status:"Derived" },
    { id:"f04", name:"research_brief.pdf", kind:"delivery", group:"audio", mime:"application/pdf", size:782000, date:"2026-12-04 10:02", sha:"a2e901b3cd4f7a68b125d09e6c3f4182", description:"A review-ready brief compiled from the transcript and editorial notes.", x:1610, y:360, parent:"f03", status:"Delivery" },
    { id:"f05", name:"campaign_photo.tif", kind:"source", group:"image", mime:"image/tiff", size:58200000, date:"2026-12-05 11:05", sha:"b9c06f3d79a2e1a43067b80c9de512ab", description:"High-resolution original image supplied for the campaign package.", x:350, y:490, parent:null, status:"Original" },
    { id:"f06", name:"campaign_photo_v2.png", kind:"derived", group:"image", mime:"image/png", size:12600000, date:"2026-12-05 11:28", sha:"c71a80d423bf9a0b8f12e61322d7ac55", description:"Colour-corrected working image derived from the original TIFF.", x:850, y:500, parent:"f05", status:"Derived" },
    { id:"f07", name:"campaign_photo_web.webp", kind:"derived", group:"image", mime:"image/webp", size:184000, date:"2026-12-05 11:34", sha:"51ee2a0d93e7b42f6c18a95d4b03e761", description:"Optimised web image exported from the second campaign version.", x:1250, y:550, parent:"f06", status:"Derived" },
    { id:"f08", name:"gallery_package.zip", kind:"delivery", group:"image", mime:"application/zip", size:3480000, date:"2026-12-05 11:42", sha:"d53a9204f1b8c07e6a439b125d8e3f70", description:"Delivery archive containing approved campaign image outputs.", x:1630, y:580, parent:"f07", status:"Delivery" },
    { id:"f09", name:"release_notes.md", kind:"source", group:"docs", mime:"text/markdown", size:18400, date:"2026-12-06 08:31", sha:"2b9d7c1e4f8a0c6d3e5b1a907f2c6d84", description:"Source notes prepared for a release documentation package.", x:360, y:770, parent:null, status:"Original" },
    { id:"f10", name:"release_notes_review.pdf", kind:"derived", group:"docs", mime:"application/pdf", size:329000, date:"2026-12-06 08:47", sha:"e4c1a9d53f807b2e6a9410c8d7f35b62", description:"PDF review copy rendered from the Markdown source.", x:840, y:760, parent:"f09", status:"Derived" },
    { id:"f11", name:"release_notes_public.pdf", kind:"delivery", group:"docs", mime:"application/pdf", size:294000, date:"2026-12-06 09:08", sha:"f71c3d90a2e84b156a7f09c2d5e63841", description:"Public-facing release notes after a metadata and content review.", x:1370, y:780, parent:"f10", status:"Delivery" },
    { id:"f12", name:"inventory_export.csv", kind:"source", group:"data", mime:"text/csv", size:96000, date:"2026-12-07 14:10", sha:"1c7a5e3b9d2f6048a1b7e0c9d3f62584", description:"Source CSV supplied for a data-cleaning workflow.", x:380, y:990, parent:null, status:"Original" },
    { id:"f13", name:"inventory_normalised.csv", kind:"derived", group:"data", mime:"text/csv", size:91000, date:"2026-12-07 14:19", sha:"9b3f7e1a0c6d4f829a5e1b7c3d0f6258", description:"Normalised dataset produced by standardising columns and values.", x:930, y:960, parent:"f12", status:"Derived" },
    { id:"f14", name:"integrity_manifest.json", kind:"evidence", group:"data", mime:"application/json", size:12400, date:"2026-12-07 14:22", sha:"3a5f8c2d1e7b9046a2f9c0d5e8b31467", description:"Example integrity manifest referencing the normalised CSV fingerprint.", x:1510, y:950, parent:"f13", status:"Evidence" }
  ];

  var processes = [
    { id:"p01", name:"Noise reduction", label:"AUDIO CLEANUP", x:565, y:335, group:"audio", from:"f01", to:"f02", detail:"Illustrative transformation event. Parameters and tool identity are sample values." },
    { id:"p02", name:"Speech transcription", label:"TRANSCRIPTION", x:1015, y:375, group:"audio", from:"f02", to:"f03", detail:"Illustrative transcription event linking the cleaned recording to the subtitle file." },
    { id:"p03", name:"Editorial assembly", label:"DOCUMENT ASSEMBLY", x:1425, y:335, group:"audio", from:"f03", to:"f04", detail:"Illustrative document assembly event." },
    { id:"p04", name:"Colour correction", label:"IMAGE EDIT", x:595, y:565, group:"image", from:"f05", to:"f06", detail:"Illustrative colour correction event." },
    { id:"p05", name:"Web optimisation", label:"IMAGE EXPORT", x:1055, y:595, group:"image", from:"f06", to:"f07", detail:"Illustrative image optimisation event." },
    { id:"p06", name:"Package delivery", label:"ARCHIVE PACKAGE", x:1445, y:610, group:"image", from:"f07", to:"f08", detail:"Illustrative delivery packaging event." },
    { id:"p07", name:"Markdown rendering", label:"DOCUMENT RENDER", x:600, y:800, group:"docs", from:"f09", to:"f10", detail:"Illustrative Markdown-to-PDF rendering event." },
    { id:"p08", name:"Review and redaction", label:"CONTENT REVIEW", x:1080, y:825, group:"docs", from:"f10", to:"f11", detail:"Illustrative review event. No actual redaction was performed." },
    { id:"p09", name:"Data normalisation", label:"DATA CLEANING", x:665, y:1010, group:"data", from:"f12", to:"f13", detail:"Illustrative data normalisation event." }
  ];

  var evidence = [
    { id:"e01", name:"SHA-256 fingerprint", label:"DIGEST", x:440, y:165, parent:"f01", group:"audio" },
    { id:"e02", name:"Source receipt", label:"RECEIPT", x:755, y:155, parent:"f02", group:"audio" },
    { id:"e03", name:"Export checksum", label:"CHECKSUM", x:1510, y:190, parent:"f04", group:"audio" },
    { id:"e04", name:"Original image digest", label:"DIGEST", x:465, y:420, parent:"f05", group:"image" },
    { id:"e05", name:"Delivery checksum", label:"CHECKSUM", x:1745, y:475, parent:"f08", group:"image" },
    { id:"e06", name:"Manifest reference", label:"MANIFEST", x:1670, y:900, parent:"f14", group:"data" }
  ];

  var edges = [];
  processes.forEach(function (p) {
    edges.push({ from:p.from, to:p.id, type:"lineage" });
    edges.push({ from:p.id, to:p.to, type:"lineage" });
  });
  evidence.forEach(function (e) { edges.push({ from:e.parent, to:e.id, type:"attests" }); });
  edges.push({ from:"f03", to:"f04", type:"secondary" });
  edges.push({ from:"f06", to:"f08", type:"secondary" });
  edges.push({ from:"f10", to:"f14", type:"secondary" });

  var imported = [];
  var pendingRemovals = new Set();
  var kept = new Set();
  var selectedId = null;
  var zoom = 1;
  var panX = 0;
  var panY = 0;
  var dragging = false;
  var dragStart = null;
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };
  var graphWorld = $("graphWorld");
  var graphViewport = $("graphViewport");
  var graphSvg = $("graphSvg");

  function allFiles() { return files.concat(imported); }
  function allNodes() { return allFiles().concat(processes.map(function (p) { return Object.assign({ kind:"transform", mime:"application/x-traceseed-process", size:0, sha:"", status:"Transform", description:p.detail }, p); })).concat(evidence.map(function (e) { return Object.assign({ kind:"evidence", mime:"application/x-traceseed-evidence", size:0, sha:"", status:"Evidence", description:"An example evidence marker in the synthetic demonstration graph." }, e); })); }
  function nodeById(id) { return allNodes().find(function (n) { return n.id === id; }); }
  function escapeHtml(value) { return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) { return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]; }); }
  function colorFor(kind) { return COLORS[kind] || COLORS.derived; }
  function formatSize(bytes) {
    if (!bytes) return "—";
    var units = ["B","KB","MB","GB"];
    var n = bytes, i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return n.toFixed(i === 0 ? 0 : 1) + " " + units[i];
  }
  function shortHash(hash) { return hash ? hash.slice(0, 12) + "…" : "Not available"; }
  function showToast(message) {
    var toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 2600);
  }
  function enabledKinds() {
    var kinds = new Set();
    if ($("filterSources").checked) kinds.add("source");
    if ($("filterTransforms").checked) kinds.add("transform");
    if ($("filterDerived").checked) { kinds.add("derived"); kinds.add("delivery"); }
    if ($("filterEvidence").checked) kinds.add("evidence");
    return kinds;
  }
  function visibleNode(node, kinds) {
    if (!kinds.has(node.kind)) return false;
    if (pendingRemovals.has(node.id)) return false;
    if ($("hideIsolated").checked && !edges.some(function (e) { return e.from === node.id || e.to === node.id; })) return false;
    return true;
  }
  function renderList() {
    var query = $("searchInput").value.trim().toLowerCase();
    var list = $("fileList");
    var rows = allFiles().filter(function (f) {
      if (pendingRemovals.has(f.id)) return false;
      return !query || (f.name + " " + f.sha + " " + f.mime + " " + f.id).toLowerCase().includes(query);
    });
    $("listCount").textContent = rows.length;
    list.innerHTML = rows.map(function (f) {
      var isSelected = f.id === selectedId;
      var isQueued = pendingRemovals.has(f.id);
      var isKept = kept.has(f.id);
      return '<div class="file-row ' + (isSelected ? "selected" : "") + '" data-file="' + escapeHtml(f.id) + '" role="button" tabindex="0" aria-label="Inspect ' + escapeHtml(f.name) + '">' +
        '<span class="file-color" style="background:' + colorFor(f.kind) + ';color:' + colorFor(f.kind) + '"></span>' +
        '<span class="file-info"><span class="file-name">' + escapeHtml(f.name) + (isKept ? '<span class="file-state">KEPT</span>' : "") + (isQueued ? '<span class="file-state queued">REMOVE</span>' : "") + '</span>' +
        '<span class="file-sub"><span class="file-type">' + escapeHtml(f.mime) + '</span><span>' + formatSize(f.size) + '</span><span>#' + escapeHtml(f.id) + '</span></span></span>' +
        '<span class="row-arrow">›</span></div>';
    }).join("");
    if (!rows.length) list.innerHTML = '<div class="empty-list">No artefacts match this filter.</div>';
    list.querySelectorAll("[data-file]").forEach(function (row) {
      row.addEventListener("click", function () { selectNode(row.getAttribute("data-file")); });
      row.addEventListener("keydown", function (event) { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectNode(row.getAttribute("data-file")); } });
    });
  }

  function makeSvgNode(node, selected, dimmed) {
    var r = node.kind === "transform" ? 10 : (node.kind === "evidence" ? 6 : 11);
    var label = node.label || node.name;
    var sub = node.kind === "transform" ? "PROCESS" : (node.kind === "evidence" ? "FINGERPRINT" : node.id.toUpperCase());
    return '<g class="node ' + node.kind + (selected ? " selected" : "") + (dimmed ? " dimmed" : "") + '" data-node="' + escapeHtml(node.id) + '" transform="translate(' + node.x + ' ' + node.y + ')">' +
      '<circle class="halo" r="' + (r + 8) + '"/><circle class="core" r="' + r + '"/>' +
      '<text class="node-label" x="15" y="-2">' + escapeHtml(label) + '</text>' +
      '<text class="node-sub" x="15" y="10">' + escapeHtml(sub) + '</text></g>';
  }

  function renderGraph() {
    var nodes = allNodes();
    var byId = new Map(nodes.map(function (n) { return [n.id, n]; }));
    var kinds = enabledKinds();
    var selected = nodeById(selectedId);
    var related = new Set();
    if (selected) {
      related.add(selected.id);
      edges.forEach(function (e) { if (e.from === selected.id) related.add(e.to); if (e.to === selected.id) related.add(e.from); });
    }
    var clusterMarkup =
      '<g opacity=".9">' +
      '<path class="cluster-shape" d="M90 145 L530 90 L690 350 L530 650 L100 575 Z" fill="rgba(64,216,138,.035)" stroke="rgba(64,216,138,.13)"/>' +
      '<path class="cluster-shape" d="M530 90 L1170 130 L1270 600 L930 760 L690 350 Z" fill="rgba(179,75,212,.035)" stroke="rgba(179,75,212,.13)"/>' +
      '<path class="cluster-shape" d="M1170 130 L1740 150 L1760 590 L1270 600 Z" fill="rgba(238,91,103,.035)" stroke="rgba(238,91,103,.13)"/>' +
      '<path class="cluster-shape" d="M930 760 L1270 600 L1760 590 L1730 1010 L1090 1080 Z" fill="rgba(73,197,216,.03)" stroke="rgba(73,197,216,.12)"/>' +
      '<text class="cluster-label" x="125" y="125">SOURCE MATERIAL</text><text class="cluster-sub" x="125" y="143">ORIGINAL INPUTS</text>' +
      '<text class="cluster-label" x="690" y="120">TRANSFORMATION LAYER</text><text class="cluster-sub" x="690" y="138">PROCESSES AND DERIVATIONS</text>' +
      '<text class="cluster-label" x="1320" y="165">OUTPUTS & DELIVERY</text><text class="cluster-sub" x="1320" y="183">DISTRIBUTED ARTEFACTS</text>' +
      '<text class="cluster-label" x="1240" y="1050">INTEGRITY EVIDENCE</text><text class="cluster-sub" x="1240" y="1068">DIGESTS AND MANIFEST REFERENCES</text></g>';

    var edgeMarkup = edges.map(function (e) {
      var a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b || !visibleNode(a, kinds) || !visibleNode(b, kinds)) return "";
      var dim = related.size && !related.has(a.id) && !related.has(b.id);
      return '<path class="edge ' + (e.type === "secondary" ? "secondary" : (e.type === "attests" ? "attests" : "")) + (related.has(a.id) && related.has(b.id) ? " active" : "") + '" style="' + (dim ? "opacity:.08" : "") + '" d="M' + a.x + " " + a.y + " C" + (a.x + b.x) / 2 + " " + a.y + " " + (a.x + b.x) / 2 + " " + b.y + " " + b.x + " " + b.y + '"/>';
    }).join("");

    var nodeMarkup = nodes.filter(function (n) { return visibleNode(n, kinds); }).map(function (n) {
      var dimmed = related.size && !related.has(n.id);
      return makeSvgNode(n, n.id === selectedId, dimmed);
    }).join("");

    graphWorld.innerHTML = clusterMarkup + '<g id="edgeLayer">' + edgeMarkup + '</g><g id="nodeLayer">' + nodeMarkup + '</g>';
    graphWorld.setAttribute("transform", "translate(" + panX + " " + panY + ") scale(" + zoom + ")");
    graphWorld.querySelectorAll("[data-node]").forEach(function (nodeEl) {
      nodeEl.addEventListener("click", function (event) { event.stopPropagation(); selectNode(nodeEl.getAttribute("data-node")); });
    });
    $("visibleNodeCount").textContent = nodes.filter(function (n) { return visibleNode(n, kinds); }).length + " NODES";
    $("zoomLabel").textContent = Math.round(zoom * 100) + "%";
    updateCounts();
  }

  function updateCounts() {
    $("artifactCount").textContent = allFiles().filter(function (f) { return !pendingRemovals.has(f.id); }).length;
    $("relationshipCount").textContent = edges.length;
    $("fingerprintCount").textContent = evidence.length + imported.length;
    $("removalCount").textContent = pendingRemovals.size;
  }

  function renderInspector(node) {
    var empty = $("inspectorEmpty"), body = $("inspectorBody");
    if (!node) {
      $("inspectorTitle").textContent = "Select a node";
      empty.classList.remove("hidden");
      body.classList.add("hidden");
      body.innerHTML = "";
      return;
    }
    $("inspectorTitle").textContent = node.name || node.label || node.id;
    empty.classList.add("hidden");
    body.classList.remove("hidden");
    var parents = edges.filter(function (e) { return e.to === node.id; }).map(function (e) { return nodeById(e.from); }).filter(Boolean);
    var children = edges.filter(function (e) { return e.from === node.id; }).map(function (e) { return nodeById(e.to); }).filter(Boolean);
    var color = colorFor(node.kind);
    body.innerHTML =
      '<div class="detail-kind"><i style="background:' + color + '"></i>' + escapeHtml((node.kind || "artefact").toUpperCase()) + ' · ' + escapeHtml(node.status || "Process") + '</div>' +
      '<p class="detail-description">' + escapeHtml(node.description || "No description supplied.") + '</p>' +
      '<div class="detail-grid"><div class="detail-cell"><span>File type</span><strong>' + escapeHtml(node.mime || "Process record") + '</strong></div>' +
      '<div class="detail-cell"><span>Size</span><strong>' + formatSize(node.size) + '</strong></div>' +
      '<div class="detail-cell"><span>Recorded</span><strong>' + escapeHtml(node.date || "Sample event") + '</strong></div>' +
      '<div class="detail-cell"><span>Relationships</span><strong>' + (parents.length + children.length) + '</strong></div></div>' +
      (node.sha ? '<div class="hash-box"><span>SHA-256 / SAMPLE FINGERPRINT</span><code>' + escapeHtml(node.sha) + '</code></div>' : "") +
      '<div class="detail-links"><span class="detail-chip">Parents: ' + parents.length + '</span><span class="detail-chip">Children: ' + children.length + '</span><span class="detail-chip">' + escapeHtml(node.group || "session") + '</span></div>' +
      '<p class="detail-caveat">Sample metadata is illustrative. A digest identifies file bytes; it does not prove authorship, origin, creation time or authenticity.</p>';
  }

  function selectNode(id) {
    selectedId = id;
    var node = nodeById(id);
    if (node && node.kind === "transform") {
      var source = node.from ? nodeById(node.from) : null;
      if (source && source.kind !== "transform") selectedId = node.id;
    }
    renderList();
    renderGraph();
    renderInspector(nodeById(selectedId));
  }

  function exportManifest() {
    var manifest = {
      product: "TraceSeed",
      manifestVersion: "0.1-demo",
      exportedAt: new Date().toISOString(),
      session: "browser-local",
      disclaimer: "Synthetic sample data and locally imported metadata. SHA-256 fingerprints identify bytes but do not prove authorship or authenticity.",
      artefacts: allFiles().filter(function (f) { return !pendingRemovals.has(f.id); }).map(function (f) {
        return { id:f.id, name:f.name, mediaType:f.mime, sizeBytes:f.size, recordedAt:f.date, sha256:f.sha || null, kind:f.kind, parent:f.parent || null, status:f.status, importedLocally:!!f.local };
      }),
      processes: processes.map(function (p) { return { id:p.id, name:p.name, input:p.from, output:p.to, note:p.detail }; }),
      evidence: evidence.map(function (e) { return { id:e.id, type:e.label, parent:e.parent, note:"Synthetic demonstration evidence marker." }; }),
      relationships: edges,
      keptArtefactIds: Array.from(kept),
      excludedArtefactIds: Array.from(pendingRemovals)
    };
    var blob = new Blob([JSON.stringify(manifest, null, 2)], { type:"application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "traceseed-provenance-manifest.json";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    showToast("Provenance session manifest exported.");
  }

  function applyRemovals() {
    if (!pendingRemovals.size) { showToast("No artefacts are queued for removal."); return; }
    var count = pendingRemovals.size;
    var ids = new Set(pendingRemovals);
    files = files.filter(function (f) { return !ids.has(f.id); });
    imported = imported.filter(function (f) { return !ids.has(f.id); });
    edges = edges.filter(function (e) { return !ids.has(e.from) && !ids.has(e.to); });
    pendingRemovals.clear();
    if (selectedId && ids.has(selectedId)) selectedId = null;
    renderAll();
    renderInspector(nodeById(selectedId));
    showToast(count + " artefact(s) removed from this in-memory session only. No disk files were deleted.");
  }

  async function importFiles(fileList) {
    var candidates = Array.from(fileList || []);
    if (!candidates.length) return;
    var added = 0;
    for (var i = 0; i < candidates.length; i++) {
      var file = candidates[i];
      if (file.size > 100 * 1024 * 1024) { showToast(file.name + " exceeds the 100 MB prototype limit."); continue; }
      if (!window.crypto || !crypto.subtle) { showToast("Local SHA-256 requires a secure browser context such as HTTPS or localhost."); return; }
      try {
        var bytes = await file.arrayBuffer();
        var digest = await crypto.subtle.digest("SHA-256", bytes);
        var hash = Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
        bytes = null;
        var id = "local-" + Date.now().toString(36) + "-" + i;
        var fileNode = {
          id:id, name:file.name, kind:"source", group:"local-import", mime:file.type || "application/octet-stream",
          size:file.size, date:new Date(file.lastModified || Date.now()).toISOString().slice(0,16).replace("T"," "),
          sha:hash, description:"File selected by the user and fingerprinted in this browser session. File bytes were not uploaded.",
          x:210 + (added % 5) * 48, y:220 + (imported.length % 10) * 66, parent:null, status:"Local import", local:true
        };
        imported.push(fileNode);
        var evId = id + "-hash";
        evidence.push({ id:evId, name:"Local SHA-256 fingerprint", label:"SHA-256", x:fileNode.x + 125, y:fileNode.y + 20, parent:id, group:"local-import", local:true });
        edges.push({ from:id, to:evId, type:"attests" });
        added++;
      } catch (error) {
        showToast("Could not fingerprint " + file.name + ". " + (error && error.message ? error.message : ""));
      }
    }
    $("sessionLabel").textContent = "LOCAL + DEMO";
    $("fileInput").value = "";
    renderAll();
    if (added) {
      var latest = imported[imported.length - 1];
      selectNode(latest.id);
      showToast(added + " file(s) fingerprinted locally. No file contents were uploaded.");
    }
  }

  function renderAll() { renderList(); renderGraph(); updateCounts(); }

  $("searchInput").addEventListener("input", renderList);
  ["filterSources","filterTransforms","filterDerived","filterEvidence","hideIsolated"].forEach(function (id) {
    $(id).addEventListener("change", renderGraph);
  });
  $("resetFilters").addEventListener("click", function () {
    ["filterSources","filterTransforms","filterDerived","filterEvidence"].forEach(function (id) { $(id).checked = true; });
    $("hideIsolated").checked = false;
    $("searchInput").value = "";
    renderAll();
  });
  $("keepButton").addEventListener("click", function () {
    if (!selectedId || !nodeById(selectedId)) { showToast("Select an artefact first."); return; }
    kept.add(selectedId); renderList(); showToast("Artefact marked to keep in this session.");
  });
  $("removeButton").addEventListener("click", function () {
    var node = nodeById(selectedId);
    if (!node || node.kind === "transform" || node.kind === "evidence") { showToast("Select a file artefact to queue for removal."); return; }
    pendingRemovals.add(selectedId); renderAll(); renderInspector(null); showToast("Queued for session removal. Original file is untouched.");
  });
  $("applyRemovals").addEventListener("click", applyRemovals);
  $("exportButton").addEventListener("click", exportManifest);
  $("exportTop").addEventListener("click", exportManifest);
  $("fileInput").addEventListener("change", function (event) { importFiles(event.target.files); });

  $("zoomIn").addEventListener("click", function () { zoom = Math.min(2.2, zoom + .15); renderGraph(); });
  $("zoomOut").addEventListener("click", function () { zoom = Math.max(.55, zoom - .15); renderGraph(); });
  $("fitGraph").addEventListener("click", function () { zoom = 1; panX = 0; panY = 0; renderGraph(); });
  $("closeInspector").addEventListener("click", function () { selectedId = null; renderGraph(); renderInspector(null); renderList(); });

  graphViewport.addEventListener("pointerdown", function (event) {
    if (event.target.closest("[data-node]")) return;
    dragging = true;
    dragStart = { x:event.clientX, y:event.clientY, panX:panX, panY:panY };
    graphViewport.classList.add("dragging");
    graphViewport.setPointerCapture(event.pointerId);
  });
  graphViewport.addEventListener("pointermove", function (event) {
    if (!dragging || !dragStart) return;
    var rect = graphViewport.getBoundingClientRect();
    panX = dragStart.panX + (event.clientX - dragStart.x) * 1800 / rect.width;
    panY = dragStart.panY + (event.clientY - dragStart.y) * 1100 / rect.height;
    graphWorld.setAttribute("transform", "translate(" + panX + " " + panY + ") scale(" + zoom + ")");
  });
  graphViewport.addEventListener("pointerup", function () { dragging = false; dragStart = null; graphViewport.classList.remove("dragging"); });
  graphViewport.addEventListener("pointercancel", function () { dragging = false; dragStart = null; graphViewport.classList.remove("dragging"); });
  graphViewport.addEventListener("wheel", function (event) {
    event.preventDefault();
    zoom = Math.max(.55, Math.min(2.2, zoom + (event.deltaY < 0 ? .08 : -.08)));
    renderGraph();
  }, { passive:false });
  graphSvg.addEventListener("click", function (event) {
    if (!event.target.closest("[data-node]")) { selectedId = null; renderList(); renderGraph(); renderInspector(null); }
  });

  $("aboutButton").addEventListener("click", function () { $("aboutPopover").classList.toggle("hidden"); });
  $("closeAbout").addEventListener("click", function () { $("aboutPopover").classList.add("hidden"); });
  $("openSidebar").addEventListener("click", function () { $("sidebar").classList.add("open"); });
  $("collapseSidebar").addEventListener("click", function () { $("sidebar").classList.remove("open"); });
  $("fileList").addEventListener("click", function (event) {
    var row = event.target.closest("[data-file]");
    if (row && window.matchMedia("(max-width: 760px)").matches) $("sidebar").classList.remove("open");
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { event.preventDefault(); $("searchInput").focus(); }
    if (event.key === "Escape") { $("aboutPopover").classList.add("hidden"); $("sidebar").classList.remove("open"); }
  });

  renderAll();
  renderInspector(null);
})();