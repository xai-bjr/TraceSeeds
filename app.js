(function () {
  "use strict";

  var Core = window.TraceSeedCore;
  if (!Core) throw new Error("TraceSeedCore failed to load.");
  var COLORS = { source:"#40d88a", transform:"#b34bd4", derived:"#49c5d8", delivery:"#ee5b67", evidence:"#e5c44f" };
  var demoFiles = [
    {id:"demo-audio-original",name:"field_recording.wav",kind:"source",group:"audio",mime:"audio/wav",size:24800000,date:"DEMO · 04 DEC",sha:"8a4f2d7a9b3f1b42d9c7e88a2d771f0c",description:"Synthetic source recording in the demonstration graph.",x:260,y:260,status:"Demo source",demo:true},
    {id:"demo-audio-clean",name:"field_recording_clean.wav",kind:"derived",group:"audio",mime:"audio/wav",size:22100000,date:"DEMO · 04 DEC",sha:"4cc81b7e22a0d4b4a60f251a60a3e4ce",description:"Synthetic derived audio file in the demonstration graph.",x:720,y:250,status:"Demo derived",demo:true},
    {id:"demo-transcript",name:"transcript_v1.srt",kind:"derived",group:"audio",mime:"text/srt",size:48200,date:"DEMO · 04 DEC",sha:"6f3e2d8c1a7b0f443b2c9d88e5a77f10",description:"Synthetic transcript in the demonstration graph.",x:1140,y:300,status:"Demo derived",demo:true},
    {id:"demo-brief",name:"research_brief.pdf",kind:"delivery",group:"audio",mime:"application/pdf",size:782000,date:"DEMO · 04 DEC",sha:"a2e901b3cd4f7a68b125d09e6c3f4182",description:"Synthetic delivery document in the demonstration graph.",x:1550,y:360,status:"Demo delivery",demo:true},
    {id:"demo-photo",name:"campaign_photo.tif",kind:"source",group:"image",mime:"image/tiff",size:58200000,date:"DEMO · 05 DEC",sha:"b9c06f3d79a2e1a43067b80c9de512ab",description:"Synthetic source image in the demonstration graph.",x:300,y:560,status:"Demo source",demo:true},
    {id:"demo-photo-edit",name:"campaign_photo_v2.png",kind:"derived",group:"image",mime:"image/png",size:12600000,date:"DEMO · 05 DEC",sha:"c71a80d423bf9a0b8f12e61322d7ac55",description:"Synthetic edited image in the demonstration graph.",x:760,y:550,status:"Demo derived",demo:true},
    {id:"demo-photo-web",name:"campaign_photo_web.webp",kind:"derived",group:"image",mime:"image/webp",size:184000,date:"DEMO · 05 DEC",sha:"51ee2a0d93e7b42f6c18a95d4b03e761",description:"Synthetic web export in the demonstration graph.",x:1180,y:565,status:"Demo derived",demo:true},
    {id:"demo-package",name:"gallery_package.zip",kind:"delivery",group:"image",mime:"application/zip",size:3480000,date:"DEMO · 05 DEC",sha:"d53a9204f1b8c07e6a439b125d8e3f70",description:"Synthetic delivery archive in the demonstration graph.",x:1580,y:620,status:"Demo delivery",demo:true},
    {id:"demo-notes",name:"release_notes.md",kind:"source",group:"docs",mime:"text/markdown",size:18400,date:"DEMO · 06 DEC",sha:"2b9d7c1e4f8a0c6d3e5b1a907f2c6d84",description:"Synthetic source notes in the demonstration graph.",x:300,y:850,status:"Demo source",demo:true},
    {id:"demo-notes-pdf",name:"release_notes_review.pdf",kind:"derived",group:"docs",mime:"application/pdf",size:329000,date:"DEMO · 06 DEC",sha:"e4c1a9d53f807b2e6a9410c8d7f35b62",description:"Synthetic PDF render in the demonstration graph.",x:780,y:850,status:"Demo derived",demo:true}
  ];
  var demoTransforms = [
    {id:"demo-p1",name:"Noise reduction",label:"AUDIO CLEANUP",kind:"transform",x:500,y:320,from:"demo-audio-original",to:"demo-audio-clean",detail:"Illustrative transformation event. It was not produced by analysing a real file."},
    {id:"demo-p2",name:"Speech transcription",label:"TRANSCRIPTION",kind:"transform",x:930,y:360,from:"demo-audio-clean",to:"demo-transcript",detail:"Illustrative transcription event in the synthetic graph."},
    {id:"demo-p3",name:"Editorial assembly",label:"DOCUMENT ASSEMBLY",kind:"transform",x:1360,y:330,from:"demo-transcript",to:"demo-brief",detail:"Illustrative document assembly event."},
    {id:"demo-p4",name:"Colour correction",label:"IMAGE EDIT",kind:"transform",x:520,y:600,from:"demo-photo",to:"demo-photo-edit",detail:"Illustrative image editing event."},
    {id:"demo-p5",name:"Web optimisation",label:"IMAGE EXPORT",kind:"transform",x:970,y:610,from:"demo-photo-edit",to:"demo-photo-web",detail:"Illustrative image optimisation event."},
    {id:"demo-p6",name:"Package delivery",label:"ARCHIVE PACKAGE",kind:"transform",x:1380,y:650,from:"demo-photo-web",to:"demo-package",detail:"Illustrative archive packaging event."},
    {id:"demo-p7",name:"Markdown rendering",label:"DOCUMENT RENDER",kind:"transform",x:530,y:900,from:"demo-notes",to:"demo-notes-pdf",detail:"Illustrative Markdown-to-PDF event."}
  ];
  var demoEvidence = [
    {id:"demo-e1",name:"Sample SHA-256",label:"DIGEST",kind:"evidence",x:190,y:160,parent:"demo-audio-original"},
    {id:"demo-e2",name:"Sample checksum",label:"CHECKSUM",kind:"evidence",x:1530,y:210,parent:"demo-brief"},
    {id:"demo-e3",name:"Sample image digest",label:"DIGEST",kind:"evidence",x:190,y:470,parent:"demo-photo"},
    {id:"demo-e4",name:"Sample delivery hash",label:"CHECKSUM",kind:"evidence",x:1730,y:520,parent:"demo-package"}
  ];

  var state = { artifacts:[], transformations:[], events:[], keptIds:[], signingKeyPair:null };
  var showDemo = true;
  var pendingRemovals = new Set();
  var selectedId = null;
  var zoom = 1, panX = 0, panY = 0, dragging = false, dragStart = null, toastTimer = null;
  var db = null;
  var storageMode = "memory";
  var $ = function (id) { return document.getElementById(id); };
  var graphWorld = $("graphWorld"), graphViewport = $("graphViewport"), graphSvg = $("graphSvg");

  function uid(prefix) {
    return (prefix || "id") + "-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function fmtSize(bytes) {
    if (bytes == null) return "—";
    var value = Number(bytes), units = ["B","KB","MB","GB","TB"], index = 0;
    while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
    return value.toFixed(index ? 1 : 0) + " " + units[index];
  }
  function colorFor(kind) { return COLORS[kind] || COLORS.derived; }
  function showToast(message) {
    var el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3400);
  }
  function showReport(title, lines) {
    $("resultTitle").textContent = title;
    $("resultContent").innerHTML = lines.map(function (line) {
      return '<div class="report-line ' + (line.ok ? "report-ok" : "report-warn") + '"><span>' + (line.ok ? "✓" : "!") + '</span><div><strong>' + escapeHtml(line.title) + '</strong><small>' + escapeHtml(line.detail) + '</small></div></div>';
    }).join("");
    $("resultDialog").showModal();
  }

  function openDatabase() {
    return new Promise(function (resolve) {
      if (!("indexedDB" in window)) { resolve(null); return; }
      var request = indexedDB.open("TraceSeedLocal", 1);
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains("workspace")) database.createObjectStore("workspace");
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
    });
  }
  function dbGet(key) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("workspace", "readonly");
      var req = tx.objectStore("workspace").get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function dbPut(key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("workspace", "readwrite");
      tx.objectStore("workspace").put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }
  async function loadState() {
    db = await openDatabase();
    if (db) {
      try {
        var saved = await dbGet("default");
        if (saved && typeof saved === "object") state = Object.assign(state, saved);
        storageMode = "indexeddb";
        return;
      } catch (_) {}
    }
    try {
      var fallback = localStorage.getItem("traceseed.workspace.v1");
      if (fallback) state = Object.assign(state, JSON.parse(fallback));
      storageMode = "localStorage";
    } catch (_) { storageMode = "memory"; }
  }
  async function persist() {
    if (db) {
      try {
        await dbPut("default", state);
        storageMode = "indexeddb";
        updateStorageNotice();
        return true;
      } catch (error) {
        showToast("Could not persist the signing key in IndexedDB. Your latest changes may only remain in memory.");
      }
    }
    try {
      var fallback = {
        artifacts:state.artifacts, transformations:state.transformations,
        events:state.events, keptIds:state.keptIds
      };
      localStorage.setItem("traceseed.workspace.v1", JSON.stringify(fallback));
      storageMode = "localStorage";
      updateStorageNotice();
      return true;
    } catch (_) {
      storageMode = "memory";
      updateStorageNotice();
      showToast("Browser storage is unavailable. Export a manifest to keep a copy of this workspace.");
      return false;
    }
  }
  function updateStorageNotice() {
    var small = document.querySelector(".privacy-note small");
    if (!small) return;
    small.textContent = storageMode === "indexeddb"
      ? "Metadata and history saved in this browser. File contents are not stored."
      : storageMode === "localStorage"
        ? "Metadata saved locally; signing key is not persisted in this fallback."
        : "Memory-only session. Export a manifest to keep your work.";
    $("sessionLabel").textContent = storageMode === "indexeddb" ? "LOCAL WORKSPACE" : "SESSION ONLY";
  }

  async function appendEvent(type, data) {
    var event = await Core.createChainedEvent(state.events, type, data, function () { return uid("evt"); });
    state.events.push(event);
    await persist();
    return event;
  }
  function actualNodes() {
    var artifacts = state.artifacts.map(function (a, index) {
      return Object.assign({}, a, {
        kind:a.kind || "source",
        x:Number.isFinite(a.x) ? a.x : 240 + (index % 4) * 190,
        y:Number.isFinite(a.y) ? a.y : 160 + Math.floor(index / 4) * 150,
        demo:false
      });
    });
    var transforms = state.transformations.map(function (t, index) {
      var input = artifacts.filter(function (a) { return t.inputIds.includes(a.id); });
      var x = input.length ? input.reduce(function (sum, item) { return sum + item.x; }, 0) / input.length + 120 : 720;
      var y = input.length ? input.reduce(function (sum, item) { return sum + item.y; }, 0) / input.length + 35 : 220 + index * 90;
      return {id:t.id,name:t.name,label:(t.name || "TRANSFORMATION").toUpperCase(),kind:"transform",x:x,y:y,detail:t.tool + (t.version ? " " + t.version : "") + " · " + (t.notes || "User-recorded transformation."),record:t};
    });
    var hashes = artifacts.map(function (a, index) {
      return {id:"hash-" + a.id,name:"SHA-256 fingerprint",label:"SHA-256",kind:"evidence",x:Math.min(1740,a.x+110),y:a.y-30,parent:a.id,artifact:a,group:"integrity"};
    });
    var audits = state.events.filter(function (event) {
      return event && event.type === "os.file-access-attributed" && event.data;
    }).map(function (event, index) {
      var data = event.data || {};
      var account = data.actor || {};
      var process = data.process || {};
      var artifact = artifacts.find(function (item) { return item.id === data.artifactId; });
      var actorLabel = [account.domain, account.account].filter(Boolean).join("\\") || "Unknown account";
      var executable = process.executable ? process.executable.split(/[\\/]/).pop() : "Unknown process";
      return {
        id:"audit-" + event.id,
        name:executable + " · " + actorLabel,
        label:"OS AUDIT",
        kind:"evidence",
        status:"Windows Security Event 4663",
        recordedAt:event.occurredAt,
        x:Math.min(1710,(artifact ? artifact.x : 360) + 240),
        y:(artifact ? artifact.y : 180) + 28 + (index % 4) * 28,
        parent:data.artifactId || null,
        group:"windows-security",
        auditEvent:event,
        detail:"Windows Security Event 4663 recorded an access operation for this path."
      };
    });
    return {artifacts:artifacts,transforms:transforms,hashes:hashes,audits:audits};
  }
  function allNodes() {
    var real = actualNodes();
    return (showDemo ? demoFiles.concat(demoTransforms,demoEvidence) : []).concat(real.artifacts,real.transforms,real.hashes,real.audits);
  }
  function allFiles() {
    return (showDemo ? demoFiles : []).concat(state.artifacts.map(function (a) { return Object.assign({},a,{demo:false}); }));
  }
  function nodeById(id) { return allNodes().find(function (node) { return node.id === id; }); }
  function allEdges() {
    var edges = [];
    if (showDemo) {
      demoTransforms.forEach(function (t) { edges.push({from:t.from,to:t.id,type:"lineage"},{from:t.id,to:t.to,type:"lineage"}); });
      demoEvidence.forEach(function (e) { edges.push({from:e.parent,to:e.id,type:"attests"}); });
      edges.push({from:"demo-transcript",to:"demo-brief",type:"secondary"});
    }
    state.transformations.forEach(function (t) {
      t.inputIds.forEach(function (inputId) {
        edges.push({from:inputId,to:t.id,type:"lineage"});
        edges.push({from:t.id,to:t.outputId,type:"lineage"});
      });
    });
    var realNodes = actualNodes();
    realNodes.hashes.forEach(function (h) { edges.push({from:h.parent,to:h.id,type:"attests"}); });
    realNodes.audits.forEach(function (a) { if(a.parent) edges.push({from:a.parent,to:a.id,type:"attests"}); });
    return edges;
  }
  function enabledKinds() {
    var kinds = new Set();
    if ($("filterSources").checked) kinds.add("source");
    if ($("filterTransforms").checked) kinds.add("transform");
    if ($("filterDerived").checked) { kinds.add("derived"); kinds.add("delivery"); }
    if ($("filterEvidence").checked) kinds.add("evidence");
    return kinds;
  }
  function visibleNode(node, kinds, edges, nodeIds) {
    if (!kinds.has(node.kind) || pendingRemovals.has(node.id)) return false;
    if ($("hideIsolated").checked && !edges.some(function (e) { return e.from===node.id || e.to===node.id; })) return false;
    return true;
  }
  function renderList() {
    var query = $("searchInput").value.trim().toLowerCase();
    var rows = allFiles().filter(function (a) {
      return !pendingRemovals.has(a.id) && (!query || (a.name+" "+a.id+" "+(a.sha256||a.sha||"")+" "+(a.mediaType||a.mime||"")).toLowerCase().includes(query));
    });
    $("listCount").textContent = rows.length;
    $("fileList").innerHTML = rows.map(function (a) {
      var isSelected=a.id===selectedId, isKept=state.keptIds.includes(a.id);
      var hash=a.sha256||a.sha||"";
      return '<div class="file-row '+(isSelected?"selected":"")+'" data-file="'+escapeHtml(a.id)+'" role="button" tabindex="0">' +
        '<span class="file-color" style="background:'+colorFor(a.kind||"source")+';color:'+colorFor(a.kind||"source")+'"></span>' +
        '<span class="file-info"><span class="file-name">'+escapeHtml(a.name)+(isKept?'<span class="file-state">KEPT</span>':"")+(a.demo?'<span class="file-state">DEMO</span>':"")+'</span>' +
        '<span class="file-sub"><span class="file-type">'+escapeHtml(a.mediaType||a.mime||"unknown")+'</span><span>'+fmtSize(a.sizeBytes!=null?a.sizeBytes:a.size)+'</span><span>'+escapeHtml(hash.slice(0,9)||"NO HASH")+'</span></span></span><span class="row-arrow">›</span></div>';
    }).join("") || '<div class="empty-list">No artefacts match this filter.</div>';
    $("fileList").querySelectorAll("[data-file]").forEach(function (row) {
      row.addEventListener("click",function(){selectNode(row.getAttribute("data-file"));});
      row.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();selectNode(row.getAttribute("data-file"));}});
    });
  }
  function makeNodeMarkup(node, selected, dimmed) {
    var radius=node.kind==="transform"?10:(node.kind==="evidence"?6:11);
    var label=node.label||node.name||node.id;
    var sub=node.kind==="transform"?"PROCESS":node.kind==="evidence"?"FINGERPRINT":node.id.toUpperCase().slice(0,18);
    return '<g class="node '+node.kind+(selected?" selected":"")+(dimmed?" dimmed":"")+'" data-node="'+escapeHtml(node.id)+'" transform="translate('+node.x+" "+node.y+')">' +
      '<circle class="halo" r="'+(radius+8)+'"/><circle class="core" r="'+radius+'"/>' +
      '<text class="node-label" x="15" y="-2">'+escapeHtml(label.slice(0,28))+'</text><text class="node-sub" x="15" y="10">'+escapeHtml(sub)+'</text></g>';
  }
  function renderGraph() {
    var nodes=allNodes(), edges=allEdges(), byId=new Map(nodes.map(function(n){return[n.id,n];})), kinds=enabledKinds();
    var related=new Set();
    if (selectedId) { related.add(selectedId); edges.forEach(function(e){if(e.from===selectedId)related.add(e.to);if(e.to===selectedId)related.add(e.from);}); }
    var cluster = '<g opacity=".9"><path class="cluster-shape" d="M70 120 L480 80 L630 340 L500 650 L80 590 Z" fill="rgba(64,216,138,.035)" stroke="rgba(64,216,138,.13)"/><path class="cluster-shape" d="M480 80 L1130 120 L1260 600 L900 760 L630 340 Z" fill="rgba(179,75,212,.035)" stroke="rgba(179,75,212,.13)"/><path class="cluster-shape" d="M1130 120 L1750 140 L1760 600 L1260 600 Z" fill="rgba(238,91,103,.035)" stroke="rgba(238,91,103,.13)"/><path class="cluster-shape" d="M900 760 L1260 600 L1760 600 L1730 1050 L1080 1080 Z" fill="rgba(73,197,216,.03)" stroke="rgba(73,197,216,.12)"/><text class="cluster-label" x="105" y="110">SOURCE MATERIAL</text><text class="cluster-label" x="680" y="110">TRANSFORMATION LAYER</text><text class="cluster-label" x="1310" y="155">OUTPUTS & DELIVERY</text><text class="cluster-label" x="1240" y="1045">INTEGRITY EVIDENCE</text></g>';
    var edgeMarkup=edges.map(function(e){
      var a=byId.get(e.from),b=byId.get(e.to);
      if(!a||!b||!visibleNode(a,kinds,edges)||!visibleNode(b,kinds,edges))return"";
      var faded=related.size&&!related.has(a.id)&&!related.has(b.id);
      return '<path class="edge '+(e.type==="secondary"?"secondary":e.type==="attests"?"attests":"")+(related.has(a.id)&&related.has(b.id)?" active":"")+'" style="'+(faded?"opacity:.07":"")+'" d="M'+a.x+" "+a.y+" C"+((a.x+b.x)/2)+" "+a.y+" "+((a.x+b.x)/2)+" "+b.y+" "+b.x+" "+b.y+'"/>';
    }).join("");
    var nodeMarkup=nodes.filter(function(n){return visibleNode(n,kinds,edges);}).map(function(n){
      return makeNodeMarkup(n,n.id===selectedId,related.size&&!related.has(n.id));
    }).join("");
    graphWorld.innerHTML=cluster+'<g id="edgeLayer">'+edgeMarkup+'</g><g id="nodeLayer">'+nodeMarkup+'</g>';
    graphWorld.setAttribute("transform","translate("+panX+" "+panY+") scale("+zoom+")");
    graphWorld.querySelectorAll("[data-node]").forEach(function(el){el.addEventListener("click",function(e){e.stopPropagation();selectNode(el.getAttribute("data-node"));});});
    $("visibleNodeCount").textContent=nodes.filter(function(n){return visibleNode(n,kinds,edges);}).length+" NODES";
    $("zoomLabel").textContent=Math.round(zoom*100)+"%";
    updateCounts();
  }
  function updateCounts() {
    $("artifactCount").textContent=state.artifacts.length+(showDemo?demoFiles.length:0);
    $("relationshipCount").textContent=allEdges().length;
    $("fingerprintCount").textContent=state.artifacts.filter(function(a){return !!a.sha256;}).length+(showDemo?demoEvidence.length:0);
    $("removalCount").textContent=pendingRemovals.size;
  }
  function renderInspector(node) {
    var empty=$("inspectorEmpty"),body=$("inspectorBody");
    if(!node){$("inspectorTitle").textContent="Select a node";empty.classList.remove("hidden");body.classList.add("hidden");body.innerHTML="";return;}
    $("inspectorTitle").textContent=node.name||node.label||node.id;empty.classList.add("hidden");body.classList.remove("hidden");
    var edges=allEdges(),parents=edges.filter(function(e){return e.to===node.id;}).map(function(e){return nodeById(e.from);}).filter(Boolean);
    var children=edges.filter(function(e){return e.from===node.id;}).map(function(e){return nodeById(e.to);}).filter(Boolean);
    var artifact=state.artifacts.find(function(a){return a.id===node.id;});
    var transform=state.transformations.find(function(t){return t.id===node.id;});
    var auditData=node.auditEvent&&node.auditEvent.data?node.auditEvent.data:null;
    var auditActor=auditData&&auditData.actor?auditData.actor:{};
    var auditProcess=auditData&&auditData.process?auditData.process:{};
    var auditAccess=auditData&&auditData.access?auditData.access:{};
    var hash=node.sha256||node.sha||"";
    body.innerHTML='<div class="detail-kind"><i style="background:'+colorFor(node.kind)+'"></i>'+escapeHtml((node.kind||"artefact").toUpperCase())+' · '+escapeHtml(node.status||"Recorded")+'</div>'+
      '<p class="detail-description">'+escapeHtml(node.description||node.detail||(node.demo?"Synthetic demonstration node.":"Recorded provenance entry."))+'</p>'+
      '<div class="detail-grid"><div class="detail-cell"><span>File type / record</span><strong>'+escapeHtml(node.mediaType||node.mime||"Process record")+'</strong></div>'+
      '<div class="detail-cell"><span>Size</span><strong>'+fmtSize(node.sizeBytes!=null?node.sizeBytes:node.size)+'</strong></div>'+
      '<div class="detail-cell"><span>Recorded</span><strong>'+escapeHtml(node.recordedAt||node.date||"Not recorded")+'</strong></div>'+
      '<div class="detail-cell"><span>Relationships</span><strong>'+(parents.length+children.length)+'</strong></div></div>'+
      (hash?'<div class="hash-box"><span>SHA-256 '+(node.demo?"· SYNTHETIC SAMPLE":"· CONTENT FINGERPRINT")+'</span><code>'+escapeHtml(hash)+'</code></div>':"")+
      (transform?'<div class="detail-links"><span class="detail-chip">Tool: '+escapeHtml(transform.tool)+'</span><span class="detail-chip">Inputs: '+transform.inputIds.length+'</span><span class="detail-chip">Output: '+escapeHtml(transform.outputId)+'</span></div>':"")+
      (auditData?'<div class="detail-grid"><div class="detail-cell"><span>Windows account</span><strong>'+escapeHtml([auditActor.domain,auditActor.account].filter(Boolean).join("\\\\")||"Unknown")+'</strong></div><div class="detail-cell"><span>Account SID</span><strong>'+escapeHtml(auditActor.sid||"Not supplied")+'</strong></div><div class="detail-cell"><span>Application</span><strong>'+escapeHtml(auditProcess.executable||"Not supplied")+'</strong></div><div class="detail-cell"><span>Process ID</span><strong>'+escapeHtml(String(auditProcess.pid!=null?auditProcess.pid:(auditProcess.pidHex||"Unknown")))+'</strong></div><div class="detail-cell"><span>Access rights</span><strong>'+escapeHtml(auditAccess.rights||auditAccess.mask||"Not supplied")+'</strong></div><div class="detail-cell"><span>Windows record</span><strong>'+escapeHtml(String(auditData.windowsRecordId||"Unknown"))+'</strong></div></div><p class="detail-caveat">Captured from the local Windows Security log, Event 4663. The account and process fields are OS-reported; this record is not an external timestamp or proof of intent.</p>':"")+
      '<div class="detail-links"><span class="detail-chip">Parents: '+parents.length+'</span><span class="detail-chip">Children: '+children.length+'</span><span class="detail-chip">'+escapeHtml(node.group||"workspace")+'</span></div>'+
      (artifact?'<div class="inspector-actions"><button class="button button-primary" id="verifySelectedFile" type="button">Verify file bytes</button><button class="button button-quiet" id="recordFromSelected" type="button">Record transform</button></div>':"")+
      '<p class="detail-caveat">'+(node.demo?"Synthetic example only. This is not evidence from a real file. ":"")+'A SHA-256 digest can detect a byte mismatch against a trusted recorded digest; it does not prove authorship, source, time, or truth of content.</p>';
    if(artifact){
      $("verifySelectedFile").addEventListener("click",function(){$("verifyArtifactInput").click();});
      $("recordFromSelected").addEventListener("click",openTransformDialog);
    }
  }
  function selectNode(id){selectedId=id;renderList();renderGraph();renderInspector(nodeById(id));}

  async function addImportedFiles(fileList) {
    var files=Array.from(fileList||[]);if(!files.length)return;
    for(var i=0;i<files.length;i++){
      var file=files[i];
      if(file.size>100*1024*1024){showToast(file.name+" exceeds the 100 MB prototype limit.");continue;}
      try{
        var digest=await Core.sha256Hex(await file.arrayBuffer());
        var id=uid("art");
        var index=state.artifacts.length;
        var artifact={
          id:id,name:file.name,mediaType:file.type||"application/octet-stream",sizeBytes:file.size,
          sha256:digest,recordedAt:new Date().toISOString(),
          fileLastModifiedAt:file.lastModified?new Date(file.lastModified).toISOString():null,
          fileLastModifiedNote:"Browser-reported file metadata; not independently verified.",
          kind:"source",status:"Imported locally",origin:"user-selected-file",
          description:"File selected by the user and fingerprinted locally in this browser. File contents are not uploaded or retained.",
          x:220+(index%4)*180,y:170+Math.floor(index/4)*145
        };
        state.artifacts.push(artifact);
        await appendEvent("artifact.imported",{artifactId:id,name:file.name,sha256:digest,sizeBytes:file.size});
      }catch(error){showToast("Unable to hash "+file.name+": "+error.message);}
    }
    $("fileInput").value="";
    if(files.length){showDemo=false;$("resetDemoButton").textContent="Show demo data";}
    await persist();renderAll();
    if(state.artifacts.length)selectNode(state.artifacts[state.artifacts.length-1].id);
    showToast("Files fingerprinted locally. Only metadata and hashes were saved.");
  }

  function openTransformDialog() {
    var artifacts=state.artifacts;
    if(artifacts.length<2){showToast("Import at least two files: one or more inputs and an output.");return;}
    var selected=artifacts.find(function(a){return a.id===selectedId;});
    $("transformInputs").innerHTML=artifacts.map(function(a){return '<option value="'+escapeHtml(a.id)+'" '+(selected&&selected.id===a.id?"selected":"")+'>'+escapeHtml(a.name)+'</option>';}).join("");
    $("transformOutput").innerHTML=artifacts.map(function(a){return '<option value="'+escapeHtml(a.id)+'">'+escapeHtml(a.name)+'</option>';}).join("");
    $("transformName").value="";$("transformTool").value="";$("transformVersion").value="";
    $("transformParameters").value="{}";$("transformNotes").value="";
    $("transformDialog").showModal();
  }
  async function saveTransformation(event) {
    event.preventDefault();
    var inputIds=Array.from($("transformInputs").selectedOptions).map(function(o){return o.value;});
    var outputId=$("transformOutput").value;
    if(!inputIds.length||!outputId||inputIds.includes(outputId)){showToast("Select at least one input and a different output file.");return;}
    var parameters;
    try{parameters=JSON.parse($("transformParameters").value||"{}");if(!parameters||Array.isArray(parameters)||typeof parameters!=="object")throw new Error("Parameters must be a JSON object.");}
    catch(error){showToast("Invalid parameters JSON: "+error.message);return;}
    var transformation={
      id:uid("tr"),name:$("transformName").value.trim(),tool:$("transformTool").value.trim(),
      version:$("transformVersion").value.trim()||null,inputIds:inputIds,outputId:outputId,
      parameters:parameters,notes:$("transformNotes").value.trim(),occurredAt:new Date().toISOString(),
      statementType:"user-recorded"
    };
    if(!transformation.name||!transformation.tool){showToast("Transformation name and tool are required.");return;}
    state.transformations.push(transformation);
    var output=state.artifacts.find(function(a){return a.id===outputId;});
    if(output){output.kind="derived";output.status="Derived output";output.derivedBy=transformation.id;}
    var validation=Core.validateManifest(buildManifest());
    if(!validation.valid){
      state.transformations.pop();
      if(output){output.kind="source";output.status="Imported locally";delete output.derivedBy;}
      showToast("Transformation rejected: "+validation.errors[0]);
      return;
    }
    await appendEvent("transformation.recorded",{transformationId:transformation.id,inputIds:inputIds,outputId:outputId,tool:transformation.tool,name:transformation.name});
    await persist();$("transformDialog").close();renderAll();selectNode(transformation.id);
    showToast("Lineage recorded. This is a user statement, not automatic process observation.");
  }

  function buildManifest() {
    return {
      schema:"traceseed.provenance",version:1,createdAt:new Date().toISOString(),
      generator:{name:"TraceSeed",version:"0.4.0"},
      notice:"Provenance and transformation records are supplied by the user unless a field explicitly states otherwise. SHA-256 fingerprints identify bytes and signatures verify manifest bytes, not the truth of claims.",
      artifacts:state.artifacts.map(function(a){return Object.assign({},a);}),
      transformations:state.transformations.map(function(t){return Object.assign({},t);}),
      events:state.events.map(function(e){return Object.assign({},e);})
    };
  }
  function downloadJson(data,filename) {
    var blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
    var url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},1000);
  }
  function exportManifest(){downloadJson(buildManifest(),"traceseed-provenance-manifest.json");showToast("Manifest exported. Store it separately from the files it describes.");}

  async function getSigningKeyPair() {
    if(state.signingKeyPair&&state.signingKeyPair.privateKey&&state.signingKeyPair.publicKey)return state.signingKeyPair;
    var pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
    state.signingKeyPair=pair;await persist();return pair;
  }
  async function signAndExport() {
    if(!crypto.subtle){showToast("Web Crypto is unavailable. Use HTTPS or localhost.");return;}
    var chain=await Core.verifyEventChain(state.events);
    if(!chain.valid){showReport("Cannot sign this workspace",[{ok:false,title:"Event history is invalid",detail:chain.errors.join(" ")}]);return;}
    await appendEvent("manifest.sign-requested",{artifactCount:state.artifacts.length,transformationCount:state.transformations.length});
    var manifest=buildManifest(),pair;
    try{
      pair=await getSigningKeyPair();
      var publicKey=await crypto.subtle.exportKey("spki",pair.publicKey);
      var payload=Core.stableStringify(manifest);
      var signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pair.privateKey,new TextEncoder().encode(payload));
      manifest.signature={
        algorithm:"ECDSA-P256-SHA256",
        publicKeySpki:Core.toBase64(publicKey),
        signature:Core.toBase64(signature),
        signedAt:new Date().toISOString(),
        statement:"Signature binds this manifest JSON payload to the included public key. Verify trust in that key separately."
      };
      downloadJson(manifest,"traceseed-signed-manifest.json");
      showReport("Manifest signed",[
        {ok:true,title:"Event chain verified",detail:chain.checked+" hash-linked events checked."},
        {ok:true,title:"ECDSA P-256 signature created",detail:"The browser created a local signing key and signed the exported manifest."},
        {ok:true,title:"Public key included",detail:"Anyone can verify this signature using the manifest's public key."},
        {ok:false,title:"Identity is not certified",detail:"The embedded public key is self-generated. It does not prove who signed or whether the recorded history is true."}
      ]);
    }catch(error){showToast("Signing failed: "+error.message);}
  }

  async function verifyManifestObject(manifest) {
    var validation=Core.validateManifest(manifest);
    var lines=[{ok:validation.valid,title:"Manifest structure",detail:validation.valid?"Schema, artifact references and lineage structure are valid.":validation.errors.join(" ")}];
    if(!validation.valid)return {valid:false,lines:lines};
    var chain=await Core.verifyEventChain(manifest.events);
    lines.push({ok:chain.valid,title:"Event hash chain",detail:chain.valid?chain.checked+" chained events verified.":chain.errors.join(" ")});
    var signatureValid=false;
    if(manifest.signature){
      try{
        var publicKey=await crypto.subtle.importKey("spki",Core.fromBase64(manifest.signature.publicKeySpki),{name:"ECDSA",namedCurve:"P-256"},true,["verify"]);
        var payload=Object.assign({},manifest);delete payload.signature;
        signatureValid=await crypto.subtle.verify(
          {name:"ECDSA",hash:"SHA-256"},publicKey,Core.fromBase64(manifest.signature.signature),
          new TextEncoder().encode(Core.stableStringify(payload))
        );
        lines.push({ok:signatureValid,title:"Manifest digital signature",detail:signatureValid?"Signature matches the included public key.":"Signature mismatch: payload or signature may have been modified."});
      }catch(error){lines.push({ok:false,title:"Signature verification",detail:"Could not verify: "+error.message});}
    }else{
      lines.push({ok:false,title:"Manifest signature",detail:"No digital signature is included. This manifest is unsigned."});
    }
    var eventOk=chain.valid;
    return {valid:validation.valid&&eventOk&&!!manifest.signature&&signatureValid,lines:lines};
  }

  async function readJsonFile(file) {
    if(file.size>10*1024*1024)throw new Error("Manifest exceeds the 10 MB limit.");
    return JSON.parse(await file.text());
  }
  async function handleManifestVerification(file) {
    try{
      var manifest=await readJsonFile(file),report=await verifyManifestObject(manifest);
      showReport(report.valid?"Verification passed":"Verification needs attention",report.lines);
    }catch(error){showReport("Manifest could not be verified",[{ok:false,title:"Read or validation error",detail:error.message}]);}
    $("manifestVerifyInput").value="";
  }
  async function handleManifestImport(file) {
    try{
      var manifest=await readJsonFile(file);
      var report=await verifyManifestObject(manifest);
      if(!Core.validateManifest(manifest).valid){showReport("Import rejected",report.lines);return;}
      if(!report.lines.some(function(line){return line.title==="Event hash chain"&&line.ok;})){
        showReport("Import rejected",report.lines.concat([{ok:false,title:"History check failed",detail:"A manifest with an invalid event chain cannot be imported."}]));return;
      }
      if(manifest.signature&&!report.valid){
        showReport("Import rejected",report.lines.concat([{ok:false,title:"Signature check failed",detail:"A signed manifest must pass structure, event-chain and signature checks before import."}]));return;
      }
      if(!window.confirm("Replace the current TraceSeed workspace with "+manifest.artifacts.length+" artefacts and "+manifest.transformations.length+" transformations? Export the current workspace first if you want to keep it."))return;
      state.artifacts=manifest.artifacts;
      state.transformations=manifest.transformations;
      state.events=manifest.events;
      state.keptIds=[];
      await persist();renderAll();renderInspector(null);selectedId=null;
      showReport("Manifest imported",report.lines.concat([{ok:true,title:"Workspace loaded",detail:"The manifest's artefacts, transformation records and event history are now in this browser workspace."}]));
    }catch(error){showReport("Import failed",[{ok:false,title:"Manifest error",detail:error.message}]);}
    $("manifestImportInput").value="";
  }

  async function verifySelectedFile(file) {
    var artifact=state.artifacts.find(function(a){return a.id===selectedId;});
    if(!artifact){showToast("Select a real imported artefact before verifying a file.");$("verifyArtifactInput").value="";return;}
    try{
      var digest=await Core.sha256Hex(await file.arrayBuffer());
      var match=digest.toLowerCase()===String(artifact.sha256).toLowerCase();
      var sameSize=file.size===artifact.sizeBytes;
      await appendEvent("artifact.reverified",{artifactId:artifact.id,selectedFileName:file.name,observedSha256:digest,match:match&&sameSize});
      showReport(match&&sameSize?"File integrity matched":"File integrity mismatch",[
        {ok:match,title:"SHA-256 comparison",detail:match?"Selected file bytes match the recorded digest.":"Selected file digest differs from the recorded digest."},
        {ok:sameSize,title:"File size comparison",detail:sameSize?"Selected file size matches the recorded size.":"Selected file size differs from the recorded size."},
        {ok:true,title:"Scope",detail:"This comparison establishes byte equality with the selected manifest record, not authorship, origin or creation time."}
      ]);
      if(artifact){artifact.lastVerification={at:new Date().toISOString(),match:match&&sameSize};}
      await persist();
    }catch(error){showToast("File verification failed: "+error.message);}
    $("verifyArtifactInput").value="";
  }

  function applyRemovals() {
    if(!pendingRemovals.size){showToast("No artefacts are queued for removal.");return;}
    var linked=state.transformations.filter(function(t){return pendingRemovals.has(t.outputId)||t.inputIds.some(function(id){return pendingRemovals.has(id);});});
    if(linked.length){showToast("Cannot remove a linked artefact. Preserve lineage or export the manifest first.");return;}
    var ids=Array.from(pendingRemovals);
    state.artifacts=state.artifacts.filter(function(a){return !pendingRemovals.has(a.id);});
    state.keptIds=state.keptIds.filter(function(id){return !pendingRemovals.has(id);});
    pendingRemovals.clear();selectedId=null;
    appendEvent("workspace.artifacts-removed",{artifactIds:ids}).then(function(){renderAll();renderInspector(null);showToast("Artefacts removed from this workspace only. Original files are untouched.");});
  }

  function renderAll(){renderList();renderGraph();updateCounts();}
  function hookEvents() {
    $("searchInput").addEventListener("input",renderList);
    ["filterSources","filterTransforms","filterDerived","filterEvidence","hideIsolated"].forEach(function(id){$(id).addEventListener("change",renderGraph);});
    $("resetFilters").addEventListener("click",function(){
      ["filterSources","filterTransforms","filterDerived","filterEvidence"].forEach(function(id){$(id).checked=true;});
      $("hideIsolated").checked=false;$("searchInput").value="";renderAll();
    });
    $("fileInput").addEventListener("change",function(e){addImportedFiles(e.target.files);});
    $("exportTop").addEventListener("click",exportManifest);$("exportButton").addEventListener("click",exportManifest);
    $("signExportButton").addEventListener("click",signAndExport);
    $("recordTransformButton").addEventListener("click",openTransformDialog);
    $("recordFromSelected")&&$("recordFromSelected").addEventListener("click",openTransformDialog);
    $("transformForm").addEventListener("submit",saveTransformation);
    $("closeTransform").addEventListener("click",function(){$("transformDialog").close();});
    $("cancelTransform").addEventListener("click",function(){$("transformDialog").close();});
    $("importManifestButton").addEventListener("click",function(){$("manifestImportInput").click();});
    $("verifyManifestButton").addEventListener("click",function(){$("manifestVerifyInput").click();});
    $("manifestImportInput").addEventListener("change",function(e){if(e.target.files[0])handleManifestImport(e.target.files[0]);});
    $("manifestVerifyInput").addEventListener("change",function(e){if(e.target.files[0])handleManifestVerification(e.target.files[0]);});
    $("verifyArtifactInput").addEventListener("change",function(e){if(e.target.files[0])verifySelectedFile(e.target.files[0]);});
    $("closeResult").addEventListener("click",function(){$("resultDialog").close();});
    $("resultDone").addEventListener("click",function(){$("resultDialog").close();});
    $("applyRemovals").addEventListener("click",applyRemovals);
    $("keepButton").addEventListener("click",function(){
      if(!selectedId){showToast("Select an artefact first.");return;}
      if(!state.keptIds.includes(selectedId))state.keptIds.push(selectedId);
      persist().then(renderList);showToast("Artefact marked to keep.");
    });
    $("removeButton").addEventListener("click",function(){
      var artifact=state.artifacts.find(function(a){return a.id===selectedId;});
      if(!artifact){showToast("Only locally imported artefacts can be removed from this workspace.");return;}
      pendingRemovals.add(selectedId);renderAll();renderInspector(null);showToast("Queued for workspace removal. Disk file is untouched.");
    });
    $("resetDemoButton").addEventListener("click",function(){
      showDemo=!showDemo;$("resetDemoButton").textContent=showDemo?"Hide demo data":"Show demo data";
      selectedId=null;renderAll();renderInspector(null);showToast(showDemo?"Synthetic sample graph shown.":"Synthetic sample graph hidden.");
    });
    $("zoomIn").addEventListener("click",function(){zoom=Math.min(2.2,zoom+.15);renderGraph();});
    $("zoomOut").addEventListener("click",function(){zoom=Math.max(.55,zoom-.15);renderGraph();});
    $("fitGraph").addEventListener("click",function(){zoom=1;panX=0;panY=0;renderGraph();});
    $("closeInspector").addEventListener("click",function(){selectedId=null;renderGraph();renderInspector(null);renderList();});
    graphViewport.addEventListener("pointerdown",function(e){
      if(e.target.closest("[data-node]"))return;
      dragging=true;dragStart={x:e.clientX,y:e.clientY,panX:panX,panY:panY};
      graphViewport.classList.add("dragging");graphViewport.setPointerCapture(e.pointerId);
    });
    graphViewport.addEventListener("pointermove",function(e){
      if(!dragging||!dragStart)return;
      var rect=graphViewport.getBoundingClientRect();
      panX=dragStart.panX+(e.clientX-dragStart.x)*1800/rect.width;
      panY=dragStart.panY+(e.clientY-dragStart.y)*1100/rect.height;
      graphWorld.setAttribute("transform","translate("+panX+" "+panY+") scale("+zoom+")");
    });
    ["pointerup","pointercancel","lostpointercapture"].forEach(function(name){graphViewport.addEventListener(name,function(){dragging=false;dragStart=null;graphViewport.classList.remove("dragging");});});
    graphViewport.addEventListener("wheel",function(e){e.preventDefault();zoom=Math.max(.55,Math.min(2.2,zoom+(e.deltaY<0?.08:-.08)));renderGraph();},{passive:false});
    graphSvg.addEventListener("click",function(e){if(!e.target.closest("[data-node]")){selectedId=null;renderList();renderGraph();renderInspector(null);}});
    $("aboutButton").addEventListener("click",function(){$("aboutPopover").classList.toggle("hidden");});
    $("closeAbout").addEventListener("click",function(){$("aboutPopover").classList.add("hidden");});
    $("openSidebar").addEventListener("click",function(){$("sidebar").classList.add("open");});
    $("collapseSidebar").addEventListener("click",function(){$("sidebar").classList.remove("open");});
    document.addEventListener("keydown",function(e){
      if(e.key==="/"&&document.activeElement.tagName!=="INPUT"&&document.activeElement.tagName!=="TEXTAREA"){e.preventDefault();$("searchInput").focus();}
      if(e.key==="Escape"){$("aboutPopover").classList.add("hidden");$("sidebar").classList.remove("open");}
    });
  }

  async function init() {
    hookEvents();
    await loadState();
    showDemo=state.artifacts.length===0;
    updateStorageNotice();
    renderAll();
    renderInspector(null);
    $("resetDemoButton").textContent=showDemo?"Hide demo data":"Show demo data";
    if(state.events.length){
      var chain=await Core.verifyEventChain(state.events);
      if(!chain.valid)showReport("Local history needs attention",[{ok:false,title:"Event chain verification failed",detail:chain.errors.join(" ")}]);
    }
  }
  init().catch(function(error){console.error(error);showToast("TraceSeed could not initialise: "+error.message);});
})();