/* Unified Edit PDF Studio — 11 tools in 1 interactive workspace */
const Studio = (() => {
  const RAIL_GROUPS = [
    {
      label: "Annotate & Style",
      tools: [
        { id: "edit", name: "Edit PDF", icon: "✎" },
        { id: "rotate", name: "Rotate PDF", icon: "↻" },
        { id: "page-numbers", name: "Page Numbers", icon: "#" },
        { id: "watermark", name: "Add Watermark", icon: "◈" },
        { id: "crop", name: "Crop PDF", icon: "⌌" },
      ],
    },
    {
      label: "Pages & Repair",
      tools: [
        { id: "organize", name: "Organize Pages", icon: "⊞" },
        { id: "merge", name: "Merge PDF", icon: "⊕" },
        { id: "split", name: "Split PDF", icon: "✂" },
        { id: "remove", name: "Remove Pages", icon: "✕" },
        { id: "extract", name: "Extract Pages", icon: "↗" },
        { id: "repair", name: "Repair PDF", icon: "⚒" },
      ],
    },
  ];

  const state = {
    blob: null,
    fileName: "document.pdf",
    info: null, // {page_count, size_bytes, pages:[{index, number, width, height, rotation, thumbnail}]}
    history: [],
    future: [],
    activeTool: "edit",
    currentPage: 0,
    pageImageUrl: null,
    pageImageCache: {},
    selectedPages: new Set(),
    organizeItems: [], // [{index, rotation, uid, thumbnail, origNum}]
    pageRotations: {}, // index -> delta degrees
    mergeQueue: [], // [{id, file, name, size, isWorkspace?}]
    repairReport: null,
    dragSrcIdx: null,

    // Annotation editor state
    drawMode: "text", // text | freehand | highlight | rect | ellipse | line | whiteout
    strokeColor: "#ef4444",
    strokeWidth: 3,
    fontSize: 18,
    boldText: false,
    annotations: [], // normalized coords 0..1
    isDrawing: false,
    startPt: null,
    activePoints: [],
    tempShape: null,

    // Watermark live preview state
    wm: {
      text: "CONFIDENTIAL",
      fontSize: 44,
      color: "#64748b",
      opacity: 0.25,
      angle: 35,
      position: "center",
      tiled: false,
      scope: "all",
      ranges: "",
    },

    // Page numbers live preview state
    pn: {
      position: "bottom-center",
      startNum: 1,
      fmt: "{n} / {total}",
      fontSize: 11,
      color: "#334155",
      margin: 28,
      skipFirst: false,
    },

    // Crop live preview state
    crop: {
      left: 5,
      top: 5,
      right: 5,
      bottom: 5,
      scope: "all",
      ranges: "",
    },

    // Split state
    split: {
      mode: "ranges",
      ranges: "1-2, 3-4",
      everyN: 1,
    },
  };

  function init() {
    const fileInput = document.getElementById("studioFileInput");
    const mergeInput = document.getElementById("studioMergeInput");
    const imgOverlayInput = document.getElementById("studioImageOverlayInput");
    const emptyBox = document.getElementById("studioEmpty");

    fileInput.addEventListener("change", async (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) await loadPdfFile(f);
    });

    mergeInput.addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      files.forEach((f) => {
        state.mergeQueue.push({ id: uid(), file: f, name: f.name, size: f.size });
      });
      if (!state.blob && state.mergeQueue.length > 0) {
        // Show studio shell directly in merge mode
        document.getElementById("studioEmpty").style.display = "none";
        document.getElementById("studioShell").style.display = "flex";
        state.activeTool = "merge";
      }
      renderAll();
    });

    imgOverlayInput.addEventListener("change", (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.annotations.push({
          type: "image",
          page: state.currentPage,
          x: 0.3,
          y: 0.3,
          w: 0.28,
          h: 0.16,
          dataUrl: reader.result,
        });
        redrawOverlay();
        App.toast("Image placed! Click 'Apply Edits' to embed it into the PDF.", "success");
      };
      reader.readAsDataURL(f);
    });

    // Drag-and-drop on empty state
    ["dragenter", "dragover"].forEach((ev) =>
      emptyBox.addEventListener(ev, (e) => {
        e.preventDefault();
        emptyBox.classList.add("dragover");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      emptyBox.addEventListener(ev, (e) => {
        e.preventDefault();
        emptyBox.classList.remove("dragover");
      })
    );
    emptyBox.addEventListener("drop", async (e) => {
      const files = Array.from(e.dataTransfer.files || []).filter((f) =>
        f.name.toLowerCase().endsWith(".pdf")
      );
      if (!files.length) {
        App.toast("Please drop PDF file(s).", "error");
        return;
      }
      if (files.length >= 2) {
        state.mergeQueue = files.map((f) => ({ id: uid(), file: f, name: f.name, size: f.size }));
        state.activeTool = "merge";
        await loadPdfFile(files[0], { pushHistory: false, keepTool: true });
      } else {
        await loadPdfFile(files[0]);
      }
    });

    // Global Undo keyboard shortcut inside studio
    document.addEventListener("keydown", (e) => {
      const view = document.getElementById("view-edit-studio");
      if (!view || !view.classList.contains("active")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
        e.preventDefault();
        if (state.activeTool === "edit" && state.annotations.length > 0) {
          undoAnnotation();
        } else if (state.history.length > 0) {
          undo();
        }
      }
    });
  }

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function startMergeDirect() {
    state.activeTool = "merge";
    document.getElementById("studioMergeInput").click();
  }

  async function loadSample() {
    App.loading(true, "Generating 4-page sample PDF...");
    try {
      const res = await fetch("/api/sample-pdf");
      if (!res.ok) throw new Error("Failed to load sample PDF");
      const blob = await res.blob();
      App.navigate("edit-studio");
      await loadPdfBlob(blob, "sample-pdf-studio.pdf", { pushHistory: false, keepTool: true });
      App.toast("Sample 4-page PDF loaded! Explore any tool on the left rail.", "success");
    } catch (err) {
      App.toast(err.message, "error");
    } finally {
      App.loading(false);
    }
  }

  async function loadPdfFile(file, opts = {}) {
    const loaded = await loadPdfBlob(file, file.name, opts);
    if (loaded && !opts.skipRecent) await App.registerRecentFile(file);
    return loaded;
  }

  async function loadPdfBlob(blob, name, opts = {}) {
    App.loading(true, "Reading PDF pages & thumbnails...");
    try {
      const fd = new FormData();
      fd.append("file", blob, name);
      fd.append("include_thumbnails", "true");
      fd.append("thumbnail_dpi", "42");
      const res = await fetch("/api/pdf/info", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Failed to read PDF" }));
        throw new Error(err.detail || "Failed to read PDF");
      }
      const info = await res.json();
      if (info.needs_pass) {
        App.toast("This PDF is password-protected. Use Security → Unlock PDF first.", "error");
        App.navigate("security");
        App.selectSubTab("security", "unlock");
        return false;
      }

      if (opts.pushHistory && state.blob) {
        state.history.push({ blob: state.blob, fileName: state.fileName });
        if (state.history.length > 15) state.history.shift();
        state.future = [];
      } else if (!opts.isUndoRedo && !opts.pushHistory) {
        state.history = [];
        state.future = [];
      }

      state.blob = blob;
      state.fileName = name;
      state.info = info;
      state.currentPage = Math.min(state.currentPage, Math.max(0, info.page_count - 1));
      state.pageImageCache = {};
      state.selectedPages = new Set();
      state.pageRotations = {};
      state.annotations = [];
      state.repairReport = null;
      state.organizeItems = info.pages.map((p) => ({
        uid: uid(),
        index: p.index,
        origNum: p.number,
        rotation: 0,
        thumbnail: p.thumbnail,
      }));
      if (!opts.keepQueue) {
        const others = state.mergeQueue.filter((q) => !q.isWorkspace);
        state.mergeQueue = [
          { id: uid(), file: blob, name, size: blob.size, isWorkspace: true },
          ...others,
        ];
      }

      document.getElementById("studioEmpty").style.display = "none";
      document.getElementById("studioShell").style.display = "flex";

      await ensurePageImage(state.currentPage);
      renderAll();
      return true;
    } catch (err) {
      App.toast(err.message, "error");
      return false;
    } finally {
      App.loading(false);
    }
  }

  async function ensurePageImage(pageIndex) {
    if (!state.blob) return null;
    if (state.pageImageCache[pageIndex]) {
      state.pageImageUrl = state.pageImageCache[pageIndex];
      return state.pageImageUrl;
    }
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("page_index", String(pageIndex));
    fd.append("dpi", "130");
    const res = await fetch("/api/pdf/render-page", { method: "POST", body: fd });
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    state.pageImageCache[pageIndex] = url;
    state.pageImageUrl = url;
    return url;
  }

  function selectTool(toolId) {
    state.activeTool = toolId;
    if (toolId === "remove" || toolId === "extract") {
      state.selectedPages = new Set();
    }
    if (toolId === "rotate") {
      state.pageRotations = {};
    }
    renderAll();
  }

  async function undo() {
    if (!state.history.length) return;
    const prev = state.history.pop();
    state.future.push({ blob: state.blob, fileName: state.fileName });
    await loadPdfBlob(prev.blob, prev.fileName, { isUndoRedo: true, keepTool: true });
    App.toast("Undid last change.", "success");
  }

  async function redo() {
    if (!state.future.length) return;
    const next = state.future.pop();
    state.history.push({ blob: state.blob, fileName: state.fileName });
    await loadPdfBlob(next.blob, next.fileName, { isUndoRedo: true, keepTool: true });
    App.toast("Redid change.", "success");
  }

  function downloadCurrent() {
    if (!state.blob) return App.toast("Load a PDF first.", "error");
    App.downloadBlob(state.blob, state.fileName);
  }

  function renderAll() {
    updateTopBar();
    renderRail();
    renderStage();
    renderInspector();
  }

  function updateTopBar() {
    document.getElementById("studioFileName").textContent = state.fileName || "No file";
    document.getElementById("studioPageCount").textContent = state.info
      ? `${state.info.page_count} page${state.info.page_count === 1 ? "" : "s"}`
      : "0 pages";
    document.getElementById("studioFileSize").textContent = state.blob
      ? App.formatBytes(state.blob.size)
      : "0 KB";
    document.getElementById("btnUndo").disabled = state.history.length === 0;
    document.getElementById("btnRedo").disabled = state.future.length === 0;
  }

  function renderRail() {
    const rail = document.getElementById("studioRail");
    rail.innerHTML = RAIL_GROUPS.map(
      (g) => `
      <div class="rail-group-label">${g.label}</div>
      ${g.tools
        .map(
          (t) => `
        <button class="rail-btn ${state.activeTool === t.id ? "active" : ""}" onclick="Studio.selectTool('${t.id}')">
          <span class="rail-dot">${App.iconSvg(t.id)}</span>
          <span>${t.name}</span>
        </button>`
        )
        .join("")}
    `
    ).join("");
  }

  function renderStage() {
    const stage = document.getElementById("studioStage");
    const tool = state.activeTool;

    if (!state.blob && tool !== "merge") {
      stage.innerHTML = `<div class="info-banner">Upload a PDF file to start using this tool.</div>`;
      return;
    }

    if (["edit", "watermark", "page-numbers", "crop"].includes(tool)) {
      renderCanvasStage(stage, tool);
    } else if (["organize", "rotate", "remove", "extract", "split"].includes(tool)) {
      renderGridStage(stage, tool);
    } else if (tool === "merge") {
      renderMergeStage(stage);
    } else if (tool === "repair") {
      renderRepairStage(stage);
    }
  }

  function renderCanvasStage(stage, tool) {
    const total = state.info?.page_count || 1;
    let toolbarHtml = "";

    if (tool === "edit") {
      const modes = [
        ["text", "T Text"],
        ["freehand", "✎ Draw"],
        ["highlight", "▬ Highlight"],
        ["rect", "▢ Rect"],
        ["ellipse", "◯ Circle"],
        ["line", "╱ Line"],
        ["whiteout", "▨ Whiteout"],
      ];
      toolbarHtml = `
        <div class="stage-toolbar">
          ${modes
            .map(
              ([id, label]) =>
                `<button class="draw-tool-btn ${state.drawMode === id ? "active" : ""}" onclick="Studio.setDrawMode('${id}')">${label}</button>`
            )
            .join("")}
          <button class="draw-tool-btn" onclick="document.getElementById('studioImageOverlayInput').click()">🖼 Image</button>
          <span style="width:1px;height:20px;background:var(--border);"></span>
          <button class="draw-tool-btn" onclick="Studio.undoAnnotation()">↶ Undo</button>
          <button class="draw-tool-btn" onclick="Studio.clearPageAnnotations()">Clear</button>
        </div>
      `;
    } else if (tool === "watermark") {
      toolbarHtml = `<div class="stage-toolbar"><span style="font-size:0.8rem;color:var(--text-muted);font-weight:600;">Live Watermark Preview — adjust controls on the right</span></div>`;
    } else if (tool === "page-numbers") {
      toolbarHtml = `<div class="stage-toolbar"><span style="font-size:0.8rem;color:var(--text-muted);font-weight:600;">Live Page Number Preview — page ${state.currentPage + 1} of ${total}</span></div>`;
    } else if (tool === "crop") {
      toolbarHtml = `<div class="stage-toolbar"><span style="font-size:0.8rem;color:var(--text-muted);font-weight:600;">Shaded area will be cropped out — adjust margin sliders on the right</span></div>`;
    }

    stage.innerHTML = `
      ${toolbarHtml}
      <div class="canvas-frame" id="canvasFrame" style="width: min(640px, 100%);">
        <img class="page-img" id="stagePageImg" src="${state.pageImageUrl || ""}" alt="PDF page ${state.currentPage + 1}" />
        ${tool === "edit" ? `<canvas class="overlay-canvas" id="overlayCanvas"></canvas>` : ""}
        ${tool === "watermark" ? `<div class="live-watermark-preview" id="liveWmPreview"></div>` : ""}
        ${tool === "page-numbers" ? `<div class="live-pagenum-preview" id="livePnPreview"></div>` : ""}
        ${tool === "crop" ? `<div class="crop-overlay-box" id="liveCropPreview"></div>` : ""}
      </div>
      <div class="page-nav">
        <button class="btn btn-secondary btn-sm" ${state.currentPage <= 0 ? "disabled" : ""} onclick="Studio.goPage(${state.currentPage - 1})">← Prev</button>
        <span style="font-size:0.84rem;font-weight:700;padding:0 8px;">Page ${state.currentPage + 1} / ${total}</span>
        <button class="btn btn-secondary btn-sm" ${state.currentPage >= total - 1 ? "disabled" : ""} onclick="Studio.goPage(${state.currentPage + 1})">Next →</button>
      </div>
    `;

    const img = document.getElementById("stagePageImg");
    const setupOverlays = () => {
      if (tool === "edit") bindOverlayCanvas();
      if (tool === "watermark") updateWatermarkPreview();
      if (tool === "page-numbers") updatePageNumPreview();
      if (tool === "crop") updateCropPreview();
    };
    if (img.complete) setupOverlays();
    else img.addEventListener("load", setupOverlays, { once: true });
  }

  async function goPage(idx) {
    if (!state.info || idx < 0 || idx >= state.info.page_count) return;
    state.currentPage = idx;
    await ensurePageImage(idx);
    renderStage();
  }

  // ---- Interactive Canvas Annotation Logic ----
  function setDrawMode(mode) {
    state.drawMode = mode;
    renderStage();
  }

  function undoAnnotation() {
    for (let i = state.annotations.length - 1; i >= 0; i--) {
      if (state.annotations[i].page === state.currentPage) {
        state.annotations.splice(i, 1);
        redrawOverlay();
        return;
      }
    }
  }

  function clearPageAnnotations() {
    state.annotations = state.annotations.filter((a) => a.page !== state.currentPage);
    redrawOverlay();
  }

  function bindOverlayCanvas() {
    const canvas = document.getElementById("overlayCanvas");
    const img = document.getElementById("stagePageImg");
    if (!canvas || !img) return;
    canvas.width = img.clientWidth || 600;
    canvas.height = img.clientHeight || 800;

    const getNorm = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      };
    };

    canvas.onpointerdown = (e) => {
      e.preventDefault();
      const pt = getNorm(e);
      if (state.drawMode === "text") {
        const text = prompt("Enter text to place at this spot:");
        if (text && text.trim()) {
          state.annotations.push({
            type: "text",
            page: state.currentPage,
            x: pt.x,
            y: pt.y,
            text: text.trim(),
            color: state.strokeColor,
            fontSize: state.fontSize,
            bold: state.boldText,
          });
          redrawOverlay();
        }
        return;
      }
      state.isDrawing = true;
      state.startPt = pt;
      state.activePoints = [[pt.x, pt.y]];
      canvas.setPointerCapture?.(e.pointerId);
    };

    canvas.onpointermove = (e) => {
      if (!state.isDrawing) return;
      const pt = getNorm(e);
      if (state.drawMode === "freehand") {
        state.activePoints.push([pt.x, pt.y]);
        state.tempShape = {
          type: "freehand",
          page: state.currentPage,
          points: state.activePoints,
          color: state.strokeColor,
          strokeWidth: state.strokeWidth,
        };
      } else if (state.drawMode === "line") {
        state.tempShape = {
          type: "line",
          page: state.currentPage,
          x1: state.startPt.x,
          y1: state.startPt.y,
          x2: pt.x,
          y2: pt.y,
          color: state.strokeColor,
          strokeWidth: state.strokeWidth,
        };
      } else {
        state.tempShape = {
          type: state.drawMode,
          page: state.currentPage,
          x: Math.min(state.startPt.x, pt.x),
          y: Math.min(state.startPt.y, pt.y),
          w: Math.abs(pt.x - state.startPt.x),
          h: Math.abs(pt.y - state.startPt.y),
          color: state.strokeColor,
          strokeWidth: state.strokeWidth,
        };
      }
      redrawOverlay();
    };

    canvas.onpointerup = () => {
      if (!state.isDrawing) return;
      state.isDrawing = false;
      if (state.tempShape) {
        state.annotations.push(state.tempShape);
        state.tempShape = null;
      }
      redrawOverlay();
    };

    redrawOverlay();
  }

  function redrawOverlay() {
    const canvas = document.getElementById("overlayCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const list = state.annotations.filter((a) => a.page === state.currentPage);
    if (state.tempShape) list.push(state.tempShape);

    list.forEach((a) => {
      ctx.save();
      if (a.type === "text") {
        const pxSize = Math.max(10, (a.fontSize / 595) * w);
        ctx.font = `${a.bold ? "bold " : ""}${pxSize}px Helvetica, Arial, sans-serif`;
        ctx.fillStyle = a.color;
        ctx.textBaseline = "top";
        ctx.fillText(a.text, a.x * w, a.y * h);
      } else if (a.type === "whiteout") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(a.x * w, a.y * h, a.w * w, a.h * h);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(a.x * w, a.y * h, a.w * w, a.h * h);
      } else if (a.type === "highlight") {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = a.color;
        ctx.fillRect(a.x * w, a.y * h, a.w * w, a.h * h);
      } else if (a.type === "rect") {
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.strokeWidth || 2;
        ctx.strokeRect(a.x * w, a.y * h, a.w * w, a.h * h);
      } else if (a.type === "ellipse") {
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.strokeWidth || 2;
        ctx.beginPath();
        ctx.ellipse((a.x + a.w / 2) * w, (a.y + a.h / 2) * h, (a.w / 2) * w, (a.h / 2) * h, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (a.type === "line") {
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.strokeWidth || 2;
        ctx.beginPath();
        ctx.moveTo(a.x1 * w, a.y1 * h);
        ctx.lineTo(a.x2 * w, a.y2 * h);
        ctx.stroke();
      } else if (a.type === "freehand" && a.points?.length > 1) {
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.strokeWidth || 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(a.points[0][0] * w, a.points[0][1] * h);
        for (let i = 1; i < a.points.length; i++) {
          ctx.lineTo(a.points[i][0] * w, a.points[i][1] * h);
        }
        ctx.stroke();
      } else if (a.type === "image" && a.dataUrl) {
        const imgEl = new Image();
        imgEl.onload = () => ctx.drawImage(imgEl, a.x * w, a.y * h, a.w * w, a.h * h);
        imgEl.src = a.dataUrl;
      }
      ctx.restore();
    });
  }

  // ---- Live Previews (Watermark, Page Numbers, Crop) ----
  function updateWatermarkPreview() {
    const el = document.getElementById("liveWmPreview");
    if (!el) return;
    const wm = state.wm;
    const safeText = App.escapeHtml(wm.text || "WATERMARK");
    const scaledSize = Math.max(12, Math.round(wm.fontSize * 0.85));
    const style = `color:${wm.color};opacity:${wm.opacity};font-size:${scaledSize}px;font-weight:800;transform:rotate(${-wm.angle}deg);white-space:nowrap;`;

    if (wm.tiled) {
      el.style.display = "grid";
      el.style.gridTemplateColumns = "1fr 1fr";
      el.style.placeItems = "center";
      el.innerHTML = Array.from({ length: 6 })
        .map(() => `<span style="${style}">${safeText}</span>`)
        .join("");
    } else {
      el.style.display = "flex";
      const posMap = {
        center: ["center", "center", "0"],
        "top-left": ["flex-start", "flex-start", "28px"],
        "top-right": ["flex-start", "flex-end", "28px"],
        "bottom-left": ["flex-end", "flex-start", "28px"],
        "bottom-right": ["flex-end", "flex-end", "28px"],
      };
      const [ai, jc, pad] = posMap[wm.position] || posMap.center;
      el.style.alignItems = ai;
      el.style.justifyContent = jc;
      el.style.padding = pad;
      el.innerHTML = `<span style="${style}">${safeText}</span>`;
    }
  }

  function updatePageNumPreview() {
    const el = document.getElementById("livePnPreview");
    if (!el) return;
    const pn = state.pn;
    if (pn.skipFirst && state.currentPage === 0) {
      el.textContent = "(skipped on page 1)";
      el.style.opacity = "0.5";
    } else {
      const total = state.info.page_count - (pn.skipFirst ? 1 : 0);
      const n = pn.startNum + state.currentPage - (pn.skipFirst ? 1 : 0);
      const totalDisp = pn.startNum + total - 1;
      el.textContent = pn.fmt.replace("{n}", n).replace("{total}", totalDisp);
      el.style.opacity = "1";
    }
    el.style.color = pn.color;
    el.style.fontSize = `${Math.max(10, pn.fontSize)}px`;
    el.style.top = pn.position.includes("top") ? `${Math.round(pn.margin * 0.7)}px` : "auto";
    el.style.bottom = pn.position.includes("bottom") ? `${Math.round(pn.margin * 0.7)}px` : "auto";
    el.style.left = pn.position.includes("left")
      ? `${Math.round(pn.margin * 0.7)}px`
      : pn.position.includes("center")
      ? "50%"
      : "auto";
    el.style.right = pn.position.includes("right") ? `${Math.round(pn.margin * 0.7)}px` : "auto";
    el.style.transform = pn.position.includes("center") ? "translateX(-50%)" : "none";
  }

  function updateCropPreview() {
    const el = document.getElementById("liveCropPreview");
    if (!el) return;
    const { left, top, right, bottom } = state.crop;
    el.innerHTML = `
      <div class="crop-mask" style="top:0;left:0;right:0;height:${top}%;"></div>
      <div class="crop-mask" style="bottom:0;left:0;right:0;height:${bottom}%;"></div>
      <div class="crop-mask" style="top:${top}%;bottom:${bottom}%;left:0;width:${left}%;"></div>
      <div class="crop-mask" style="top:${top}%;bottom:${bottom}%;right:0;width:${right}%;"></div>
      <div class="crop-border" style="top:${top}%;bottom:${bottom}%;left:${left}%;right:${right}%;"></div>
    `;
  }

  // ---- Thumbnail Grid Stage ----
  function renderGridStage(stage, tool) {
    const items = tool === "organize" ? state.organizeItems : state.info.pages;
    const hintMap = {
      organize: "Drag & drop pages to reorder, or use buttons to rotate, duplicate, or delete.",
      rotate: "Click pages to rotate individual pages — or rotate all at once from the right panel.",
      remove: "Click the pages you want to REMOVE (marked in red).",
      extract: "Click the pages you want to EXTRACT into a new PDF.",
      split: "Preview pages below and choose how to split in the right panel.",
    };

    stage.innerHTML = `
      <div class="stage-toolbar">
        <span style="font-size:0.82rem;color:var(--text-muted);font-weight:600;">${hintMap[tool]}</span>
        ${
          ["remove", "extract"].includes(tool)
            ? `
          <button class="draw-tool-btn" onclick="Studio.selectQuick('all')">All</button>
          <button class="draw-tool-btn" onclick="Studio.selectQuick('odd')">Odd</button>
          <button class="draw-tool-btn" onclick="Studio.selectQuick('even')">Even</button>
          <button class="draw-tool-btn" onclick="Studio.selectQuick('none')">Clear</button>
        `
            : ""
        }
      </div>
      <div class="thumb-grid" id="thumbGrid">
        ${items
          .map((item, pos) => {
            const pIdx = item.index;
            const rot =
              tool === "organize"
                ? item.rotation || 0
                : state.pageRotations[pIdx] || 0;
            const isSel = state.selectedPages.has(pIdx);
            const cls =
              tool === "remove" && isSel
                ? "marked-remove"
                : tool === "extract" && isSel
                ? "selected"
                : "";
            return `
            <div class="thumb-card ${cls}"
                 draggable="${tool === "organize"}"
                 data-pos="${pos}"
                 onclick="Studio.onThumbClick('${tool}', ${pIdx})">
              ${isSel && tool === "remove" ? `<span class="thumb-badge">✕</span>` : ""}
              ${isSel && tool === "extract" ? `<span class="thumb-badge">✓</span>` : ""}
              <div class="thumb-img-wrap">
                <img src="${item.thumbnail}" alt="Page ${pIdx + 1}" style="transform:rotate(${rot}deg);" />
              </div>
              <div class="thumb-footer">
                <span>Page ${tool === "organize" ? item.origNum : item.number}${rot ? ` (${rot}°)` : ""}</span>
                ${
                  tool === "organize"
                    ? `
                  <div class="thumb-actions" onclick="event.stopPropagation()">
                    <button class="mini-btn" title="Rotate 90°" onclick="Studio.orgRotate(${pos})">↻</button>
                    <button class="mini-btn" title="Duplicate" onclick="Studio.orgDuplicate(${pos})">⧉</button>
                    <button class="mini-btn danger" title="Delete" onclick="Studio.orgDelete(${pos})">✕</button>
                  </div>`
                    : tool === "rotate"
                    ? `
                  <div class="thumb-actions" onclick="event.stopPropagation()">
                    <button class="mini-btn" title="Rotate -90°" onclick="Studio.rotSingle(${pIdx}, -90)">↺</button>
                    <button class="mini-btn" title="Rotate +90°" onclick="Studio.rotSingle(${pIdx}, 90)">↻</button>
                  </div>`
                    : ""
                }
              </div>
            </div>`;
          })
          .join("")}
      </div>
    `;

    if (tool === "organize") {
      document.querySelectorAll(".thumb-card").forEach((card) => {
        card.addEventListener("dragstart", () => {
          state.dragSrcIdx = Number(card.dataset.pos);
          card.classList.add("dragging");
        });
        card.addEventListener("dragend", () => card.classList.remove("dragging"));
        card.addEventListener("dragover", (e) => {
          e.preventDefault();
          card.classList.add("drag-over");
        });
        card.addEventListener("dragleave", () => card.classList.remove("drag-over"));
        card.addEventListener("drop", (e) => {
          e.preventDefault();
          card.classList.remove("drag-over");
          const targetIdx = Number(card.dataset.pos);
          if (state.dragSrcIdx === null || state.dragSrcIdx === targetIdx) return;
          const [moved] = state.organizeItems.splice(state.dragSrcIdx, 1);
          state.organizeItems.splice(targetIdx, 0, moved);
          state.dragSrcIdx = null;
          renderStage();
        });
      });
    }
  }

  function onThumbClick(tool, pIdx) {
    if (tool === "remove" || tool === "extract") {
      if (state.selectedPages.has(pIdx)) state.selectedPages.delete(pIdx);
      else state.selectedPages.add(pIdx);
      renderStage();
      renderInspector();
    } else if (tool === "rotate") {
      rotSingle(pIdx, 90);
    }
  }

  function selectQuick(mode) {
    state.selectedPages.clear();
    const n = state.info.page_count;
    for (let i = 0; i < n; i++) {
      if (mode === "all") state.selectedPages.add(i);
      if (mode === "odd" && (i + 1) % 2 === 1) state.selectedPages.add(i);
      if (mode === "even" && (i + 1) % 2 === 0) state.selectedPages.add(i);
    }
    renderStage();
    renderInspector();
  }

  function rotSingle(pIdx, delta) {
    state.pageRotations[pIdx] = ((state.pageRotations[pIdx] || 0) + delta + 360) % 360;
    renderStage();
    renderInspector();
  }

  function orgRotate(pos) {
    state.organizeItems[pos].rotation = ((state.organizeItems[pos].rotation || 0) + 90) % 360;
    renderStage();
  }
  function orgDuplicate(pos) {
    const clone = { ...state.organizeItems[pos], uid: uid() };
    state.organizeItems.splice(pos + 1, 0, clone);
    renderStage();
    renderInspector();
  }
  function orgDelete(pos) {
    if (state.organizeItems.length <= 1) {
      App.toast("Cannot delete the last remaining page.", "error");
      return;
    }
    state.organizeItems.splice(pos, 1);
    renderStage();
    renderInspector();
  }

  // ---- Merge Stage ----
  function renderMergeStage(stage) {
    stage.innerHTML = `
      <div style="width:100%;max-width:680px;">
        <div class="dropzone" onclick="document.getElementById('studioMergeInput').click()">
          <strong>+ Add PDF Files to Merge</strong>
          <span>Click to pick multiple PDFs — arrange order below and combine into one PDF</span>
        </div>
        <div class="file-queue">
          ${state.mergeQueue
            .map(
              (item, idx) => `
            <div class="queue-item">
              <div class="queue-item-left">
                <span class="queue-index">${idx + 1}</span>
                <div style="min-width:0;">
                  <div class="queue-name">${App.escapeHtml(item.name)}</div>
                  <div class="queue-size">${App.formatBytes(item.size)}${item.isWorkspace ? " · Active Workspace PDF" : ""}</div>
                </div>
              </div>
              <div class="thumb-actions">
                <button class="mini-btn" ${idx === 0 ? "disabled" : ""} onclick="Studio.moveMerge(${idx}, -1)">↑</button>
                <button class="mini-btn" ${idx === state.mergeQueue.length - 1 ? "disabled" : ""} onclick="Studio.moveMerge(${idx}, 1)">↓</button>
                <button class="mini-btn danger" onclick="Studio.removeMerge(${idx})">✕</button>
              </div>
            </div>`
            )
            .join("")}
          ${state.mergeQueue.length === 0 ? `<div class="info-banner" style="text-align:center;">No PDFs queued yet. Add at least 2 PDF files to merge.</div>` : ""}
        </div>
      </div>
    `;
  }

  function moveMerge(idx, delta) {
    const ni = idx + delta;
    if (ni < 0 || ni >= state.mergeQueue.length) return;
    const [item] = state.mergeQueue.splice(idx, 1);
    state.mergeQueue.splice(ni, 0, item);
    renderStage();
  }
  function removeMerge(idx) {
    state.mergeQueue.splice(idx, 1);
    renderStage();
    renderInspector();
  }

  // ---- Repair Stage ----
  function renderRepairStage(stage) {
    const r = state.repairReport;
    stage.innerHTML = `
      <div style="width:100%;max-width:600px;text-align:center;margin-top:16px;">
        <div style="width:68px;height:68px;border-radius:18px;background:var(--success-soft);color:var(--success);display:grid;place-items:center;font-size:1.9rem;margin:0 auto 14px;">⚒</div>
        <h3 style="font-size:1.25rem;font-weight:800;margin-bottom:6px;">PDF Structural Diagnostics &amp; Repair</h3>
        <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:18px;">
          Rebuilds damaged cross-reference tables, removes orphaned objects, and linearizes streams using <strong>qpdf</strong>, <strong>pikepdf</strong> &amp; <strong>PyMuPDF</strong>.
        </p>
        ${
          r
            ? `
          <div class="stat-row" style="text-align:left;">
            <div class="stat-box"><small>Method</small><strong style="font-size:0.9rem;">${App.escapeHtml(r.method)}</strong></div>
            <div class="stat-box"><small>Pages Verified</small><strong>${r.page_count}</strong></div>
            <div class="stat-box"><small>Original Size</small><strong>${App.formatBytes(r.original_size)}</strong></div>
            <div class="stat-box"><small>Repaired Size</small><strong>${App.formatBytes(r.repaired_size)}</strong></div>
          </div>
          <div class="result-banner" style="text-align:left;">
            <div>
              <strong>✓ Repair Complete</strong>
              <div style="font-size:0.8rem;color:var(--text-muted);">${(r.notes || []).map(App.escapeHtml).join(" · ")}</div>
            </div>
            <button class="btn btn-success btn-sm" onclick="Studio.downloadCurrent()">Download Repaired</button>
          </div>`
            : `<div class="info-banner">Click <strong>"Repair &amp; Clean PDF"</strong> on the right panel to run recovery and inspect the report.</div>`
        }
      </div>
    `;
  }

  // ---- Right Contextual Inspector ----
  function renderInspector() {
    const ins = document.getElementById("studioInspector");
    const tool = state.activeTool;

    if (tool === "edit") {
      const count = state.annotations.length;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Edit PDF Annotations</div>
          <div class="inspector-desc">Pick a tool above the page and click or drag directly on the PDF canvas.</div>
        </div>
        <div class="form-group">
          <label>Stroke / Text Color</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="color" value="${state.strokeColor}" onchange="Studio.setProp('strokeColor', this.value)" />
            <div style="display:flex;gap:5px;">
              ${["#ef4444", "#2563eb", "#16a34a", "#f59e0b", "#111827"]
                .map(
                  (c) =>
                    `<button style="width:22px;height:22px;border-radius:6px;border:1px solid var(--border);background:${c};cursor:pointer;" onclick="Studio.setProp('strokeColor','${c}')"></button>`
                )
                .join("")}
            </div>
          </div>
        </div>
        <div class="form-group">
          <label>Stroke Width <span class="val">${state.strokeWidth}px</span></label>
          <input type="range" min="1" max="12" value="${state.strokeWidth}" oninput="Studio.setProp('strokeWidth', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'px'" />
        </div>
        <div class="form-group">
          <label>Text Font Size <span class="val">${state.fontSize}pt</span></label>
          <input type="range" min="10" max="48" value="${state.fontSize}" oninput="Studio.setProp('fontSize', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'pt'" />
        </div>
        <label class="checkbox-row">
          <input type="checkbox" ${state.boldText ? "checked" : ""} onchange="Studio.setProp('boldText', this.checked)" />
          <span>Bold text</span>
        </label>
        <div class="info-banner">Pending edits: <strong>${count}</strong> item${count === 1 ? "" : "s"}</div>
        <button class="btn btn-primary" ${count === 0 ? "disabled" : ""} onclick="Studio.applyAnnotations()">Apply Edits to PDF</button>
      `;
    } else if (tool === "rotate") {
      const pendingCount = Object.values(state.pageRotations).filter((v) => v !== 0).length;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Rotate PDF</div>
          <div class="inspector-desc">Rotate individual pages by clicking thumbnails, or rotate the entire document.</div>
        </div>
        <div class="row-2">
          <button class="btn btn-secondary" onclick="Studio.rotateAll(90)">↻ All +90°</button>
          <button class="btn btn-secondary" onclick="Studio.rotateAll(-90)">↺ All -90°</button>
        </div>
        <button class="btn btn-secondary" onclick="Studio.rotateAll(180)">⇅ Flip All 180°</button>
        <div class="info-banner">Pages rotated: <strong>${pendingCount}</strong></div>
        <button class="btn btn-primary" ${pendingCount === 0 ? "disabled" : ""} onclick="Studio.applyRotate()">Save Rotation</button>
      `;
    } else if (tool === "page-numbers") {
      const pn = state.pn;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Add Page Numbers</div>
          <div class="inspector-desc">Configure position, numbering format, and live-preview right on the page.</div>
        </div>
        <div class="form-group">
          <label>Position</label>
          <select class="input" onchange="Studio.setPn('position', this.value)">
            ${[
              ["bottom-center", "Bottom Center"],
              ["bottom-right", "Bottom Right"],
              ["bottom-left", "Bottom Left"],
              ["top-center", "Top Center"],
              ["top-right", "Top Right"],
              ["top-left", "Top Left"],
            ]
              .map(([v, l]) => `<option value="${v}" ${pn.position === v ? "selected" : ""}>${l}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Format ({n} = page, {total} = total)</label>
          <select class="input" onchange="Studio.setPn('fmt', this.value)">
            ${["{n} / {total}", "Page {n} of {total}", "{n}", "- {n} -"]
              .map((f) => `<option value="${f}" ${pn.fmt === f ? "selected" : ""}>${f}</option>`)
              .join("")}
          </select>
        </div>
        <div class="row-2">
          <div class="form-group">
            <label>Start #</label>
            <input type="number" class="input" min="1" value="${pn.startNum}" oninput="Studio.setPn('startNum', Number(this.value)||1)" />
          </div>
          <div class="form-group">
            <label>Font Size</label>
            <input type="number" class="input" min="7" max="32" value="${pn.fontSize}" oninput="Studio.setPn('fontSize', Number(this.value)||11)" />
          </div>
        </div>
        <div class="form-group">
          <label>Margin <span class="val">${pn.margin}pt</span></label>
          <input type="range" min="12" max="72" value="${pn.margin}" oninput="Studio.setPn('margin', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'pt'" />
        </div>
        <div class="form-group">
          <label>Color</label>
          <input type="color" value="${pn.color}" onchange="Studio.setPn('color', this.value)" />
        </div>
        <label class="checkbox-row">
          <input type="checkbox" ${pn.skipFirst ? "checked" : ""} onchange="Studio.setPn('skipFirst', this.checked)" />
          <span>Skip first page (cover page)</span>
        </label>
        <button class="btn btn-primary" onclick="Studio.applyPageNumbers()">Add Page Numbers</button>
      `;
    } else if (tool === "watermark") {
      const wm = state.wm;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Add Watermark</div>
          <div class="inspector-desc">Type your watermark text and watch it preview live over the PDF page.</div>
        </div>
        <div class="form-group">
          <label>Watermark Text</label>
          <input type="text" class="input" value="${App.escapeHtml(wm.text)}" oninput="Studio.setWm('text', this.value)" placeholder="CONFIDENTIAL" />
        </div>
        <div class="form-group">
          <label>Opacity <span class="val">${Math.round(wm.opacity * 100)}%</span></label>
          <input type="range" min="0.08" max="0.9" step="0.02" value="${wm.opacity}" oninput="Studio.setWm('opacity', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=Math.round(this.value*100)+'%'" />
        </div>
        <div class="form-group">
          <label>Font Size <span class="val">${wm.fontSize}px</span></label>
          <input type="range" min="18" max="96" value="${wm.fontSize}" oninput="Studio.setWm('fontSize', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'px'" />
        </div>
        <div class="form-group">
          <label>Angle <span class="val">${wm.angle}°</span></label>
          <input type="range" min="-90" max="90" value="${wm.angle}" oninput="Studio.setWm('angle', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'°'" />
        </div>
        <div class="row-2">
          <div class="form-group">
            <label>Position</label>
            <select class="input" onchange="Studio.setWm('position', this.value)">
              ${["center", "top-left", "top-right", "bottom-left", "bottom-right"]
                .map((p) => `<option value="${p}" ${wm.position === p ? "selected" : ""}>${p}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Color</label>
            <input type="color" value="${wm.color}" onchange="Studio.setWm('color', this.value)" />
          </div>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" ${wm.tiled ? "checked" : ""} onchange="Studio.setWm('tiled', this.checked)" />
          <span>Repeat tiled pattern</span>
        </label>
        <div class="form-group">
          <label>Apply to pages (blank = all)</label>
          <input type="text" class="input" value="${wm.ranges}" oninput="Studio.setWm('ranges', this.value)" placeholder="e.g. 1-2, 4" />
        </div>
        <button class="btn btn-primary" onclick="Studio.applyWatermark()">Apply Watermark</button>
      `;
    } else if (tool === "crop") {
      const c = state.crop;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Crop PDF</div>
          <div class="inspector-desc">Trim page margins symmetrically or per edge. Shaded borders will be removed.</div>
        </div>
        ${["top", "bottom", "left", "right"]
          .map(
            (side) => `
          <div class="form-group">
            <label style="text-transform:capitalize;">${side} margin <span class="val">${c[side]}%</span></label>
            <input type="range" min="0" max="40" value="${c[side]}" oninput="Studio.setCrop('${side}', Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'%'" />
          </div>`
          )
          .join("")}
        <button class="btn btn-secondary btn-sm" onclick="Studio.resetCrop()">Reset Margins</button>
        <div class="form-group">
          <label>Apply to pages (blank = all)</label>
          <input type="text" class="input" value="${c.ranges}" oninput="Studio.setCrop('ranges', this.value)" placeholder="e.g. 1-3" />
        </div>
        <button class="btn btn-primary" onclick="Studio.applyCrop()">Apply Crop</button>
      `;
    } else if (tool === "organize") {
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Organize Pages</div>
          <div class="inspector-desc">Drag thumbnails to reorder. Rotate, duplicate, or delete any page.</div>
        </div>
        <div class="info-banner">New document length: <strong>${state.organizeItems.length}</strong> page${state.organizeItems.length === 1 ? "" : "s"}</div>
        <button class="btn btn-secondary btn-sm" onclick="Studio.reverseOrganize()">⇅ Reverse Page Order</button>
        <button class="btn btn-primary" onclick="Studio.applyOrganize()">Save New Page Order</button>
      `;
    } else if (tool === "merge") {
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Merge PDF</div>
          <div class="inspector-desc">Combine 2 or more PDF files in the exact order shown in the queue.</div>
        </div>
        <div class="info-banner">Files in queue: <strong>${state.mergeQueue.length}</strong></div>
        <button class="btn btn-secondary" onclick="document.getElementById('studioMergeInput').click()">+ Add More PDFs</button>
        <button class="btn btn-primary" ${state.mergeQueue.length < 2 ? "disabled" : ""} onclick="Studio.applyMerge()">Merge &amp; Open in Studio</button>
      `;
    } else if (tool === "split") {
      const sp = state.split;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Split PDF</div>
          <div class="inspector-desc">Split your PDF into individual pages or custom page range files (downloaded as ZIP).</div>
        </div>
        <div class="form-group">
          <label>Split Mode</label>
          <select class="input" onchange="Studio.setSplit('mode', this.value)">
            <option value="ranges" ${sp.mode === "ranges" ? "selected" : ""}>Custom ranges</option>
            <option value="every" ${sp.mode === "every" ? "selected" : ""}>Every N pages</option>
            <option value="all" ${sp.mode === "all" ? "selected" : ""}>Every page separately</option>
          </select>
        </div>
        ${
          sp.mode === "ranges"
            ? `<div class="form-group"><label>Ranges (comma-separated)</label><input class="input" value="${sp.ranges}" oninput="Studio.setSplit('ranges', this.value)" placeholder="1-2, 3-4" /></div>`
            : sp.mode === "every"
            ? `<div class="form-group"><label>Pages per split file</label><input type="number" class="input" min="1" value="${sp.everyN}" oninput="Studio.setSplit('everyN', Number(this.value)||1)" /></div>`
            : ""
        }
        <button class="btn btn-primary" onclick="Studio.applySplit()">✂ Split &amp; Download</button>
      `;
    } else if (tool === "remove") {
      const count = state.selectedPages.size;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Remove Pages</div>
          <div class="inspector-desc">Select the thumbnails you want to delete from this PDF.</div>
        </div>
        <div class="info-banner">Selected for removal: <strong>${count}</strong> page${count === 1 ? "" : "s"}</div>
        <button class="btn btn-danger" ${count === 0 ? "disabled" : ""} onclick="Studio.applyRemove()">Remove Selected Pages</button>
      `;
    } else if (tool === "extract") {
      const count = state.selectedPages.size;
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Extract Pages</div>
          <div class="inspector-desc">Extract selected pages into a brand-new standalone PDF document.</div>
        </div>
        <div class="info-banner">Selected to extract: <strong>${count}</strong> page${count === 1 ? "" : "s"}</div>
        <button class="btn btn-primary" ${count === 0 ? "disabled" : ""} onclick="Studio.applyExtract(false)">Extract &amp; Download</button>
        <button class="btn btn-secondary" ${count === 0 ? "disabled" : ""} onclick="Studio.applyExtract(true)">Extract &amp; Open Here</button>
      `;
    } else if (tool === "repair") {
      ins.innerHTML = `
        <div>
          <div class="inspector-title">Repair PDF</div>
          <div class="inspector-desc">Fix corrupted xref tables, broken streams, and malformed headers automatically.</div>
        </div>
        <button class="btn btn-primary" onclick="Studio.applyRepair()">⚒ Repair &amp; Clean PDF</button>
      `;
    }
  }

  // ---- Property Setters ----
  function setProp(k, v) { state[k] = v; }
  function setWm(k, v) { state.wm[k] = v; updateWatermarkPreview(); }
  function setPn(k, v) { state.pn[k] = v; updatePageNumPreview(); }
  function setCrop(k, v) { state.crop[k] = v; updateCropPreview(); }
  function resetCrop() {
    state.crop.left = state.crop.top = state.crop.right = state.crop.bottom = 0;
    updateCropPreview();
    renderInspector();
  }
  function setSplit(k, v) { state.split[k] = v; renderInspector(); }

  function rotateAll(deg) {
    state.info.pages.forEach((p) => {
      state.pageRotations[p.index] = ((state.pageRotations[p.index] || 0) + deg + 360) % 360;
    });
    renderStage();
    renderInspector();
  }

  function reverseOrganize() {
    state.organizeItems.reverse();
    renderStage();
  }

  // ---- Backend API Actions ----
  async function postAndReload(url, formData, newName, msg) {
    App.loading(true, msg || "Applying changes...");
    try {
      const res = await fetch(url, { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Operation failed." }));
        throw new Error(err.detail || "Operation failed.");
      }
      const reportHdr = res.headers.get("X-Report");
      const report = reportHdr ? JSON.parse(reportHdr) : null;
      const blob = await res.blob();
      await loadPdfBlob(blob, newName || state.fileName, { pushHistory: true, keepTool: true });
      App.toast("Changes applied! You can Undo anytime or Download PDF.", "success");
      return report;
    } catch (err) {
      App.toast(err.message, "error");
      return null;
    } finally {
      App.loading(false);
    }
  }

  async function applyAnnotations() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("annotations", JSON.stringify(state.annotations));
    await postAndReload("/api/edit/annotate", fd, state.fileName, "Embedding edits into PDF...");
  }

  async function applyRotate() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("page_rotations", JSON.stringify(state.pageRotations));
    await postAndReload("/api/edit/rotate", fd, state.fileName, "Rotating pages...");
  }

  async function applyPageNumbers() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("position", state.pn.position);
    fd.append("start_num", String(state.pn.startNum));
    fd.append("fmt", state.pn.fmt);
    fd.append("font_size", String(state.pn.fontSize));
    fd.append("color", state.pn.color);
    fd.append("margin", String(state.pn.margin));
    fd.append("skip_first", String(state.pn.skipFirst));
    await postAndReload("/api/edit/page-numbers", fd, state.fileName, "Adding page numbers...");
  }

  async function applyWatermark() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("text", state.wm.text);
    fd.append("font_size", String(state.wm.fontSize));
    fd.append("color", state.wm.color);
    fd.append("opacity", String(state.wm.opacity));
    fd.append("angle", String(state.wm.angle));
    fd.append("position", state.wm.position);
    fd.append("tiled", String(state.wm.tiled));
    fd.append("pages", state.wm.ranges);
    await postAndReload("/api/edit/watermark", fd, state.fileName, "Applying watermark...");
  }

  async function applyCrop() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("left_pct", String(state.crop.left));
    fd.append("top_pct", String(state.crop.top));
    fd.append("right_pct", String(state.crop.right));
    fd.append("bottom_pct", String(state.crop.bottom));
    fd.append("pages", state.crop.ranges);
    await postAndReload("/api/edit/crop", fd, state.fileName, "Cropping PDF margins...");
  }

  async function applyOrganize() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append(
      "order",
      JSON.stringify(state.organizeItems.map((it) => ({ index: it.index, rotation: it.rotation || 0 })))
    );
    await postAndReload("/api/edit/organize", fd, state.fileName, "Reordering pages...");
  }

  async function applyMerge() {
    if (state.mergeQueue.length < 2) return App.toast("Add at least 2 PDFs to merge.", "error");
    const fd = new FormData();
    state.mergeQueue.forEach((item) => fd.append("files", item.file, item.name));
    await postAndReload("/api/edit/merge", fd, "merged.pdf", "Merging PDFs...");
  }

  async function applySplit() {
    App.loading(true, "Splitting PDF...");
    try {
      const fd = new FormData();
      fd.append("file", state.blob, state.fileName);
      fd.append("mode", state.split.mode);
      fd.append("ranges", state.split.ranges);
      fd.append("every_n", String(state.split.everyN));
      const res = await fetch("/api/edit/split", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Split failed." }));
        throw new Error(err.detail);
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const isZip = blob.type.includes("zip") || cd.includes(".zip");
      App.downloadBlob(blob, isZip ? "split-pages.zip" : "split-part.pdf");
      App.toast("Split complete! Download started.", "success");
    } catch (err) {
      App.toast(err.message, "error");
    } finally {
      App.loading(false);
    }
  }

  async function applyRemove() {
    const pages = Array.from(state.selectedPages).sort((a, b) => a - b);
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    fd.append("pages", JSON.stringify(pages));
    await postAndReload("/api/edit/remove-pages", fd, state.fileName, "Removing selected pages...");
  }

  async function applyExtract(openInStudio) {
    const pages = Array.from(state.selectedPages).sort((a, b) => a - b);
    App.loading(true, "Extracting pages...");
    try {
      const fd = new FormData();
      fd.append("file", state.blob, state.fileName);
      fd.append("pages", JSON.stringify(pages));
      const res = await fetch("/api/edit/extract-pages", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Extract failed." }));
        throw new Error(err.detail);
      }
      const blob = await res.blob();
      if (openInStudio) {
        await loadPdfBlob(blob, "extracted-pages.pdf", { pushHistory: true, keepTool: true });
        App.toast("Extracted PDF opened in Studio!", "success");
      } else {
        App.downloadBlob(blob, "extracted-pages.pdf");
        App.toast("Extracted pages downloaded!", "success");
      }
    } catch (err) {
      App.toast(err.message, "error");
    } finally {
      App.loading(false);
    }
  }

  async function applyRepair() {
    const fd = new FormData();
    fd.append("file", state.blob, state.fileName);
    const report = await postAndReload("/api/edit/repair", fd, "repaired-" + state.fileName, "Running PDF repair diagnostics...");
    if (report) {
      state.repairReport = report;
      renderStage();
    }
  }

  return {
    init,
    loadSample,
    loadPdfFile,
    startMergeDirect,
    selectTool,
    undo,
    redo,
    downloadCurrent,
    goPage,
    setDrawMode,
    undoAnnotation,
    clearPageAnnotations,
    onThumbClick,
    selectQuick,
    rotSingle,
    rotateAll,
    orgRotate,
    orgDuplicate,
    orgDelete,
    reverseOrganize,
    moveMerge,
    removeMerge,
    setProp,
    setWm,
    setPn,
    setCrop,
    resetCrop,
    setSplit,
    applyAnnotations,
    applyRotate,
    applyPageNumbers,
    applyWatermark,
    applyCrop,
    applyOrganize,
    applyMerge,
    applySplit,
    applyRemove,
    applyExtract,
    applyRepair,
  };
})();
