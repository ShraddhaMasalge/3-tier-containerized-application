/* PDF Studio — Main SPA Controller, Catalog, Optimize, Convert, Security & AI Tools */
const App = (() => {
  const CATALOG = [
    // Unified Edit PDF Tab (11 grouped tools)
    { id: "edit", cat: "edit-pdf", name: "Edit PDF", desc: "Add text, draw freehand, highlight, shapes, whiteout & images.", icon: "✎", color: "bg-purple", badge: "Edit PDF Tab", action: () => openEditorTool("edit") },
    { id: "rotate", cat: "edit-pdf", name: "Rotate PDF", desc: "Rotate individual pages or the whole document smoothly.", icon: "↻", color: "bg-purple", badge: "Edit PDF Tab", action: () => openEditorTool("rotate") },
    { id: "page-numbers", cat: "edit-pdf", name: "Add Page Numbers", desc: "Stamp page numbers with live position & format preview.", icon: "#", color: "bg-purple", badge: "Edit PDF Tab", action: () => openEditorTool("page-numbers") },
    { id: "watermark", cat: "edit-pdf", name: "Add Watermark", desc: "Add angled, semi-transparent or tiled text watermarks.", icon: "◈", color: "bg-purple", badge: "Edit PDF Tab", action: () => openEditorTool("watermark") },
    { id: "crop", cat: "edit-pdf", name: "Crop PDF", desc: "Trim margins visually with live crop-mask sliders.", icon: "⌌", color: "bg-purple", badge: "Edit PDF Tab", action: () => openEditorTool("crop") },
    { id: "merge", cat: "edit-pdf", name: "Merge PDF", desc: "Combine multiple PDFs in any custom order.", icon: "⊕", color: "bg-coral", badge: "Edit PDF Tab", action: () => openEditorTool("merge") },
    { id: "split", cat: "edit-pdf", name: "Split PDF", desc: "Split by custom ranges, every N pages, or individual pages.", icon: "✂", color: "bg-coral", badge: "Edit PDF Tab", action: () => openEditorTool("split") },
    { id: "remove", cat: "edit-pdf", name: "Remove Pages", desc: "Click page thumbnails to delete unwanted pages instantly.", icon: "✕", color: "bg-coral", badge: "Edit PDF Tab", action: () => openEditorTool("remove") },
    { id: "extract", cat: "edit-pdf", name: "Extract Pages", desc: "Pull selected pages into a new standalone PDF.", icon: "↗", color: "bg-coral", badge: "Edit PDF Tab", action: () => openEditorTool("extract") },
    { id: "organize", cat: "edit-pdf", name: "Organize PDF", desc: "Drag & drop reorder, duplicate, rotate & delete pages.", icon: "⊞", color: "bg-coral", badge: "Edit PDF Tab", action: () => openEditorTool("organize") },
    { id: "repair", cat: "edit-pdf", name: "Repair PDF", desc: "Fix broken PDF structures & streams with qpdf/pikepdf.", icon: "⚒", color: "bg-green", badge: "Edit PDF Tab", action: () => openEditorTool("repair") },

    // Optimize PDF
    { id: "compress", cat: "optimize", name: "Compress PDF", desc: "Shrink PDF size while preserving sharp text and visuals.", icon: "⤢", color: "bg-green", badge: "Optimize", action: () => navigate("optimize") },

    // Convert TO PDF (+ Scan to PDF)
    { id: "jpg-to-pdf", cat: "convert-to", name: "JPG to PDF", desc: "Turn JPG, PNG or WEBP photos into a clean PDF.", icon: "🖼", color: "bg-amber", badge: "Convert To", action: () => openSub("convert", "jpg-to-pdf") },
    { id: "word-to-pdf", cat: "convert-to", name: "Word to PDF", desc: "Convert .doc/.docx documents accurately via LibreOffice.", icon: "W", color: "bg-blue", badge: "Convert To", action: () => openSub("convert", "word-to-pdf") },
    { id: "ppt-to-pdf", cat: "convert-to", name: "PowerPoint to PDF", desc: "Export .ppt/.pptx slide decks to crisp PDF.", icon: "P", color: "bg-coral", badge: "Convert To", action: () => openSub("convert", "ppt-to-pdf") },
    { id: "excel-to-pdf", cat: "convert-to", name: "Excel to PDF", desc: "Convert .xls/.xlsx spreadsheets to formatted PDF.", icon: "X", color: "bg-green", badge: "Convert To", action: () => openSub("convert", "excel-to-pdf") },
    { id: "html-to-pdf", cat: "convert-to", name: "HTML to PDF", desc: "Render HTML code or uploaded .html files to PDF.", icon: "</>", color: "bg-amber", badge: "Convert To", action: () => openSub("convert", "html-to-pdf") },
    { id: "scan-to-pdf", cat: "convert-to", name: "Scan to PDF", desc: "Capture with camera or upload photos with scan filters.", icon: "📷", color: "bg-coral", badge: "Convert To", action: () => openSub("convert", "scan-to-pdf") },

    // Convert FROM PDF
    { id: "pdf-to-jpg", cat: "convert-from", name: "PDF to JPG", desc: "Export PDF pages as high-res JPGs in a ZIP archive.", icon: "▣", color: "bg-amber", badge: "Convert From", action: () => openSub("convert", "pdf-to-jpg") },
    { id: "pdf-to-word", cat: "convert-from", name: "PDF to Word", desc: "Convert PDF content into editable .docx files.", icon: "W", color: "bg-blue", badge: "Convert From", action: () => openSub("convert", "pdf-to-word") },
    { id: "pdf-to-ppt", cat: "convert-from", name: "PDF to PowerPoint", desc: "Turn each PDF page into a crisp .pptx slide.", icon: "P", color: "bg-coral", badge: "Convert From", action: () => openSub("convert", "pdf-to-ppt") },
    { id: "pdf-to-excel", cat: "convert-from", name: "PDF to Excel", desc: "Extract PDF tables & rows straight into .xlsx sheets.", icon: "X", color: "bg-green", badge: "Convert From", action: () => openSub("convert", "pdf-to-excel") },

    // PDF Security
    { id: "unlock", cat: "security", name: "Unlock PDF", desc: "Remove password protection from authorized PDFs.", icon: "🔓", color: "bg-teal", badge: "Security", action: () => openSub("security", "unlock") },
    { id: "protect", cat: "security", name: "Protect PDF", desc: "Encrypt PDFs with AES-256 passwords & permissions.", icon: "🛡", color: "bg-teal", badge: "Security", action: () => openSub("security", "protect") },
    { id: "sign", cat: "security", name: "Sign PDF", desc: "Draw, type or upload a signature and drag it onto any page.", icon: "✒", color: "bg-blue", badge: "Security", action: () => openSub("security", "sign") },
    { id: "compare", cat: "security", name: "Compare PDF", desc: "Side-by-side visual pixel diff & line-by-line text diff.", icon: "⇄", color: "bg-slate", badge: "Security", action: () => openSub("security", "compare") },

    // PDF Intelligence
    { id: "summarize", cat: "intelligence", name: "AI Summarizer", desc: "Executive summaries, bullet takeaways & key terms.", icon: "✨", color: "bg-indigo", badge: "AI", action: () => openSub("intelligence", "summarize") },
    { id: "translate", cat: "intelligence", name: "Translate PDF", desc: "Translate PDF documents into 14+ languages & export PDF.", icon: "文", color: "bg-indigo", badge: "AI", action: () => openSub("intelligence", "translate") },
    { id: "markdown", cat: "intelligence", name: "PDF to Markdown", desc: "Extract headings, bold text & paragraphs to clean .md.", icon: "M↓", color: "bg-purple", badge: "AI", action: () => openSub("intelligence", "markdown") },
  ];

  const CATEGORY_META = [
    { key: "edit-pdf", title: "Edit PDF (Unified Single Tab)", pill: "All highlighted & connected tools" },
    { key: "optimize", title: "Optimize PDF", pill: "" },
    { key: "convert-to", title: "Convert to PDF", pill: "" },
    { key: "convert-from", title: "Convert from PDF", pill: "" },
    { key: "security", title: "PDF Security", pill: "" },
    { key: "intelligence", title: "PDF Intelligence", pill: "" },
  ];

  const ui = {
    filterCat: "all",
    search: "",
    convertTab: "jpg-to-pdf",
    securityTab: "sign",
    intelTab: "summarize",
    scanImages: [],
    jpgFiles: [],
    camStream: null,
    // Sign state
    signPdfFile: null,
    signPageIndex: 0,
    signPageCount: 1,
    signPageUrl: null,
    signMode: "draw",
    signDataUrl: null,
    signPos: { x: 0.12, y: 0.72, w: 0.30, h: 0.11 },
    // Translate state
    lastTranslation: "",
    lastTranslateLang: "Spanish",
    lastMarkdown: "",
    recentFiles: [],
  };

  // ---------------- Boot ----------------
  function init() {
    initTheme();
    bindNav();
    bindAccountMenu();
    bindProfile();
    loadAccountIdentity();
    bindHomeUpload();
    bindCatalogFilters();
    renderCatalog();
    Studio.init();
    renderOptimizeCard();
    renderConvertTabs();
    renderConvertCard();
    renderSecurityTabs();
    renderSecurityCard();
    renderIntelTabs();
    renderIntelCard();
    loadRecentDocuments();
  }

  function initTheme() {
    document.documentElement.setAttribute("data-theme", "light");
  }

  function bindHomeUpload() {
    const input = document.getElementById("dashboardFileInput");
    const drop = document.getElementById("homeUploadDrop");
    const browse = document.getElementById("homeBrowseBtn");
    if (!input || !drop || !browse) return;
    browse.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      input.value = "";
      if (file) await openHomeFile(file);
    });
    drop.addEventListener("click", (event) => {
      if (!event.target.closest("button")) input.click();
    });
    ["dragenter", "dragover"].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.add("dragover");
    }));
    ["dragleave", "drop"].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.remove("dragover");
    }));
    drop.addEventListener("drop", async (event) => {
      const file = Array.from(event.dataTransfer.files || []).find((item) => item.name.toLowerCase().endsWith(".pdf"));
      if (!file) return toast("Choose a PDF file to continue.", "error");
      await openHomeFile(file);
    });
  }

  async function openHomeFile(file) {
    if (!file.name.toLowerCase().endsWith(".pdf")) return toast("Choose a PDF file to continue.", "error");
    if (file.size > 50 * 1024 * 1024) return toast("This file is larger than the 50 MB upload limit.", "error");
    const loaded = await Studio.loadPdfFile(file);
    if (!loaded) return;
    navigate("edit-studio");
  }

  async function registerRecentFile(file) {
    loading(true, "Saving document to secure history...");
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const response = await fetch("/api/documents", { method: "POST", body: form });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail || "Could not save document history.");
      const saved = await response.json();
      ui.recentFiles = [saved, ...ui.recentFiles].slice(0, 12);
      renderRecentFiles();
    } catch (error) {
      toast(error.message || "Document history is unavailable.", "error");
    } finally {
      loading(false);
    }
  }

  async function loadRecentDocuments() {
    try {
      const response = await fetch("/api/documents");
      if (!response.ok) throw new Error("Document history could not be loaded.");
      const payload = await response.json();
      ui.recentFiles = payload.documents || [];
      renderRecentFiles();
    } catch (error) {
      const mount = document.getElementById("recentDocuments");
      if (mount) mount.innerHTML = `<div class="home-recent-empty">${escapeHtml(error.message)}</div>`;
    }
  }

  function renderRecentFiles() {
    const mount = document.getElementById("recentDocuments");
    if (!mount) return;
    if (!ui.recentFiles.length) {
      mount.innerHTML = '<div class="home-recent-empty">No documents yet. Uploaded files are kept for seven days.</div>';
      return;
    }
    mount.innerHTML = ui.recentFiles.map((file) => `
      <div class="home-recent-item">
        <span class="home-file-icon" aria-hidden="true">PDF</span>
        <button class="home-file-open" type="button" data-open-document="${escapeHtml(file.id)}">
          <span class="home-file-info"><strong>${escapeHtml(file.filename)}</strong><small>${formatBytes(file.size_bytes)}</small></span>
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
        </button>
        <button class="home-file-delete" type="button" data-delete-document="${escapeHtml(file.id)}" aria-label="Delete ${escapeHtml(file.filename)} from history"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m18 6-12 12M6 6l12 12"/></svg></button>
      </div>`).join("");
    mount.querySelectorAll("[data-open-document]").forEach((button) => {
      button.addEventListener("click", () => openRecentDocument(button.dataset.openDocument));
    });
    mount.querySelectorAll("[data-delete-document]").forEach((button) => {
      button.addEventListener("click", () => deleteRecentDocument(button.dataset.deleteDocument));
    });
  }

  let profileLoaded = false;
  async function loadAccountIdentity() {
    try {
      const response = await fetch("/api/profile");
      if (!response.ok) return;
      const profile = await response.json();
      document.getElementById("accountMenuName").textContent = profile.name || "My Account";
      document.getElementById("accountMenuEmail").textContent = profile.email || "Signed in";
      setProfileAvatar(profile.name, profile.picture);
    } catch (_) { /* Account menu keeps its signed-in fallback. */ }
  }

  async function loadProfile() {
    const form = document.getElementById("profileForm");
    const list = document.getElementById("profileDocuments");
    if (!form || !list) return;
    try {
      const [profileResponse, documentsResponse] = await Promise.all([fetch("/api/profile"), fetch("/api/documents?include_all=true")]);
      if (!profileResponse.ok) throw new Error((await profileResponse.json().catch(() => ({}))).detail || "Profile could not be loaded.");
      if (!documentsResponse.ok) throw new Error("PDF history could not be loaded.");
      const profile = await profileResponse.json();
      ui.recentFiles = (await documentsResponse.json()).documents || [];
      document.getElementById("accountMenuName").textContent = profile.name || "My Account";
      document.getElementById("accountMenuEmail").textContent = profile.email || "Signed in";
      form.elements.username.value = profile.username || "";
      form.elements.name.value = profile.name || "";
      form.elements.email.value = profile.email || "";
      form.elements.picture_file.value = "";
      document.getElementById("emailVerifyForm").hidden = true;
      setProfileAvatar(profile.name, profile.picture);
      renderProfileDocuments();
      profileLoaded = true;
    } catch (error) {
      list.innerHTML = `<div class="home-recent-empty">${escapeHtml(error.message)}</div>`;
    }
  }

  function setProfileAvatar(name, picture) {
    const avatar = document.getElementById("profileAvatar");
    if (!avatar) return;
    avatar.replaceChildren();
    if (picture) {
      const image = document.createElement("img");
      image.src = picture;
      image.alt = "Profile picture";
      image.referrerPolicy = "no-referrer";
      image.onerror = () => { avatar.textContent = (name || "?").trim().charAt(0).toUpperCase() || "?"; };
      avatar.append(image);
    } else avatar.textContent = (name || "?").trim().charAt(0).toUpperCase() || "?";
    const menuAvatar = document.getElementById("accountMenuAvatar");
    const triggerAvatar = document.getElementById("accountAvatar");
    [menuAvatar, triggerAvatar].forEach((target) => {
      if (!target) return;
      target.replaceChildren();
      if (picture) {
        const image = document.createElement("img");
        image.src = picture;
        image.alt = "";
        image.referrerPolicy = "no-referrer";
        image.onerror = () => { target.textContent = (name || "?").trim().charAt(0).toUpperCase() || "?"; };
        target.append(image);
      } else target.textContent = (name || "?").trim().charAt(0).toUpperCase() || "?";
    });
  }

  function bindAccountMenu() {
    const trigger = document.getElementById("accountMenuTrigger");
    const menu = document.getElementById("accountMenu");
    if (!trigger || !menu) return;
    const close = () => { menu.hidden = true; trigger.setAttribute("aria-expanded", "false"); };
    trigger.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      trigger.setAttribute("aria-expanded", String(!menu.hidden));
    });
    menu.querySelectorAll("[data-account-action]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.accountAction;
      close();
      navigate("profile");
      const targetId = action === "history" ? "profileHistoryHeading" : action === "settings" ? "profilePasswordSection" : "profileDetailsHeading";
      requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }));
    document.addEventListener("click", (event) => { if (!event.target.closest(".account-menu-wrap")) close(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  }

  function renderProfileDocuments() {
    const mount = document.getElementById("profileDocuments");
    if (!mount) return;
    if (!ui.recentFiles.length) {
      mount.innerHTML = '<div class="home-recent-empty">No uploaded PDFs yet.</div>';
      return;
    }
    mount.innerHTML = ui.recentFiles.map((file) => `
      <div class="home-recent-item"><span class="home-file-icon" aria-hidden="true">PDF</span>
        <button class="home-file-open" type="button" data-profile-open="${escapeHtml(file.id)}"><span class="home-file-info"><strong>${escapeHtml(file.filename)}</strong><small>${formatBytes(file.size_bytes)} · ${escapeHtml(new Date(file.created_at).toLocaleDateString())}</small></span><span aria-hidden="true">Open ›</span></button>
        <button class="home-file-delete" type="button" data-profile-delete="${escapeHtml(file.id)}" aria-label="Delete ${escapeHtml(file.filename)} from history">×</button>
      </div>`).join("");
    mount.querySelectorAll("[data-profile-open]").forEach((button) => button.addEventListener("click", () => openRecentDocument(button.dataset.profileOpen)));
    mount.querySelectorAll("[data-profile-delete]").forEach((button) => button.addEventListener("click", () => deleteRecentDocument(button.dataset.profileDelete)));
  }

  function bindProfile() {
    const form = document.getElementById("profileForm");
    form?.elements.picture_file.addEventListener("change", () => {
      const file = form.elements.picture_file.files?.[0];
      if (file) setProfileAvatar(form.elements.name.value, URL.createObjectURL(file));
    });
    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = document.getElementById("profileStatus");
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      status.textContent = "Saving…";
      try {
        const response = await fetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.elements.name.value, email: form.elements.email.value }) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.detail || "Profile could not be saved.");
        form.elements.name.value = payload.name || "";
        if (!payload.email_verification_pending) form.elements.email.value = payload.email || form.elements.email.value;
        let picture = payload.picture || "";
        const pictureFile = form.elements.picture_file.files?.[0];
        if (pictureFile) {
          const upload = new FormData();
          upload.append("file", pictureFile);
          const pictureResponse = await fetch("/api/profile/picture", { method: "POST", body: upload });
          const picturePayload = await pictureResponse.json().catch(() => ({}));
          if (!pictureResponse.ok) throw new Error(picturePayload.detail || "Profile picture could not be saved.");
          picture = picturePayload.picture;
          form.elements.picture_file.value = "";
        }
        document.getElementById("accountMenuName").textContent = payload.name || "My Account";
        setProfileAvatar(payload.name, picture);
        document.getElementById("emailVerifyForm").hidden = !payload.email_verification_pending;
        status.textContent = payload.email_verification_pending ? "Profile saved. Confirm the email change from your inbox." : "Saved";
        toast(payload.email_verification_pending ? "Check your inbox to confirm the new email address." : "Profile updated.", "success");
      } catch (error) {
        status.textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById("emailVerifyForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const verifyForm = event.currentTarget;
      const status = document.getElementById("emailVerifyStatus");
      const button = verifyForm.querySelector('[type="submit"]');
      button.disabled = true;
      status.textContent = "Confirming…";
      try {
        const response = await fetch("/api/profile/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: verifyForm.elements.code.value }) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.detail || "Email could not be confirmed.");
        document.getElementById("profileEmail").value = payload.email || document.getElementById("profileEmail").value;
        document.getElementById("accountMenuEmail").textContent = payload.email || "Signed in";
        verifyForm.hidden = true;
        verifyForm.reset();
        status.textContent = "Email confirmed.";
        document.getElementById("profileStatus").textContent = "Email confirmed.";
      } catch (error) {
        status.textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById("passwordForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const passwordForm = event.currentTarget;
      const status = document.getElementById("passwordStatus");
      const button = passwordForm.querySelector('[type="submit"]');
      if (passwordForm.elements.new_password.value !== passwordForm.elements.confirm_password.value) {
        status.textContent = "The new passwords do not match.";
        return;
      }
      button.disabled = true;
      status.textContent = "Updating…";
      try {
        const response = await fetch("/api/profile/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current_password: passwordForm.elements.current_password.value, new_password: passwordForm.elements.new_password.value }) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.detail || "Password could not be updated.");
        passwordForm.reset();
        status.textContent = "Password changed.";
      } catch (error) {
        status.textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById("refreshProfileHistory")?.addEventListener("click", () => loadProfile());
  }

  async function openRecentDocument(documentId) {
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`);
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail || "Could not open this document.");
      const filename = ui.recentFiles.find((item) => item.id === documentId)?.filename || "document.pdf";
      const file = new File([await response.blob()], filename, { type: "application/pdf" });
      const loaded = await Studio.loadPdfFile(file, { skipRecent: true });
      if (loaded) navigate("edit-studio");
    } catch (error) {
      toast(error.message || "Could not open this document.", "error");
    }
  }

  async function deleteRecentDocument(documentId) {
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete this document.");
      ui.recentFiles = ui.recentFiles.filter((item) => item.id !== documentId);
      renderRecentFiles();
      renderProfileDocuments();
    } catch (error) {
      toast(error.message || "Could not delete this document.", "error");
    }
  }
  function bindNav() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.view));
    });
  }

  function navigate(view) {
    stopCamera();
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    document.querySelectorAll(".view-section").forEach((s) => s.classList.toggle("active", s.id === `view-${view}`));
    if (view === "profile" && !profileLoaded) loadProfile();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEditorTool(toolId) {
    navigate("edit-studio");
    Studio.selectTool(toolId);
  }

  function openSub(view, subId) {
    navigate(view);
    selectSubTab(view, subId);
  }

  function selectSubTab(view, subId) {
    if (view === "convert") {
      stopCamera();
      ui.convertTab = subId;
      renderConvertTabs();
      renderConvertCard();
    } else if (view === "security") {
      ui.securityTab = subId;
      renderSecurityTabs();
      renderSecurityCard();
    } else if (view === "intelligence") {
      ui.intelTab = subId;
      renderIntelTabs();
      renderIntelCard();
    }
  }

  // ---------------- Catalog ----------------
  function bindCatalogFilters() {
    document.getElementById("toolSearch").addEventListener("input", (e) => {
      ui.search = e.target.value.trim().toLowerCase();
      renderCatalog();
    });
    document.querySelectorAll("#categoryFilters .filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.filterCat = btn.dataset.cat;
        document.querySelectorAll("#categoryFilters .filter-pill").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        renderCatalog();
      });
    });
  }

  function renderCatalog() {
    const mount = document.getElementById("catalogMount");
    const html = CATEGORY_META.map((cat) => {
      if (ui.filterCat !== "all" && ui.filterCat !== cat.key) return "";
      const items = CATALOG.filter(
        (t) =>
          t.cat === cat.key &&
          (!ui.search ||
            t.name.toLowerCase().includes(ui.search) ||
            t.desc.toLowerCase().includes(ui.search))
      );
      if (!items.length) return "";
      return `
        <div class="cat-group">
          <div class="cat-header">
            <div class="cat-title">
              <span>${cat.title}</span>
              ${cat.pill ? `<span class="cat-pill">${cat.pill}</span>` : ""}
            </div>
            <span style="font-size:0.78rem;color:var(--text-soft);font-weight:600;">${items.length} tool${items.length === 1 ? "" : "s"}</span>
          </div>
          <div class="tool-grid">
            ${items
              .map(
                (t) => `
              <button class="tool-card" onclick="App.runCatalog('${t.id}')">
                <div class="tool-card-top">
                  <div class="tool-icon ${t.color}" aria-hidden="true">${iconSvg(t.id)}</div>
                  <span class="tool-badge ${t.cat === "edit-pdf" ? "edit-tab" : ""}">${t.badge}</span>
                </div>
                <h3>${t.name}</h3>
                <p>${t.desc}</p>
              </button>`
              )
              .join("")}
          </div>
        </div>
      `;
    }).join("");

    mount.innerHTML =
      html || `<div class="work-card" style="text-align:center;color:var(--text-muted);">No tools match "<strong>${escapeHtml(ui.search)}</strong>".</div>`;
  }

  function iconSvg(id) {
    const paths = {
      edit: '<path d="m15 5 4 4M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"/>',
      rotate: '<path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 1-2.3-5.7L20 9"/>',
      "page-numbers": '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
      watermark: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="8"/>',
      crop: '<path d="M6 3v12a3 3 0 0 0 3 3h12M18 21V9a3 3 0 0 0-3-3H3"/>',
      merge: '<path d="M7 7h4a5 5 0 0 1 5 5 5 5 0 0 0 5 5h-4"/><path d="m17 13 4 4-4 4M7 17h4a5 5 0 0 0 3-1"/><path d="m7 3-4 4 4 4"/>',
      split: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><path d="m20 4-8 8M14 14l6 6M8 8l4 4"/>',
      remove: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
      extract: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
      organize: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>',
      repair: '<path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 13l-3-3z"/>',
      compress: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3M8 12h8"/>',
      "jpg-to-pdf": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
      "word-to-pdf": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13l1 5 2-4 2 4 1-5"/>',
      "ppt-to-pdf": '<rect x="3" y="4" width="18" height="15" rx="2"/><path d="M8 22h8M12 19v3M9 9h3a2 2 0 0 1 0 4H9zM9 13v3"/>',
      "excel-to-pdf": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
      "html-to-pdf": '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16"/>',
      "scan-to-pdf": '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M3 12h18"/>',
      "pdf-to-jpg": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
      "pdf-to-word": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13l1 5 2-4 2 4 1-5"/>',
      "pdf-to-ppt": '<rect x="3" y="4" width="18" height="15" rx="2"/><path d="M8 22h8M12 19v3M9 9h3a2 2 0 0 1 0 4H9zM9 13v3"/>',
      "pdf-to-excel": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
      unlock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/>',
      protect: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
      sign: '<path d="m15 5 4 4M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"/><path d="M3 21h18"/>',
      compare: '<path d="M12 3v18M3 7h6M3 12h6M3 17h6M15 7h6M15 12h6M15 17h6"/>',
      summarize: '<path d="M4 6h16M4 10h12M4 14h9M4 18h7"/><circle cx="18" cy="16" r="3"/><path d="m20.2 18.2 1.3 1.3"/>',
      translate: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M14 21l5-12 5 12M16 17h6"/>',
      markdown: '<path d="M4 5h16M4 10h12M4 15h8M4 20h16"/><path d="m16 14 2 2 3-3"/>',
    };
    return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[id] || paths.extract}</svg>`;
  }

  function runCatalog(id) {
    const item = CATALOG.find((c) => c.id === id);
    if (item) item.action();
  }

  // ---------------- Utilities ----------------
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    let n = bytes;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function loading(show, text = "Processing PDF...") {
    const el = document.getElementById("loadingOverlay");
    document.getElementById("loadingText").textContent = text;
    el.classList.toggle("active", Boolean(show));
  }

  function toast(message, type = "info") {
    const stack = document.getElementById("toastContainer");
    const node = document.createElement("div");
    node.className = `toast ${type}`;
    node.textContent = message;
    stack.appendChild(node);
    setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(8px)";
      setTimeout(() => node.remove(), 220);
    }, 3600);
  }

  function bindDrop(el, inputEl, onFiles) {
    if (!el) return;
    el.addEventListener("click", () => inputEl.click());
    ["dragenter", "dragover"].forEach((ev) =>
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        el.classList.add("dragover");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        el.classList.remove("dragover");
      })
    );
    el.addEventListener("drop", (e) => {
      const files = Array.from(e.dataTransfer.files || []);
      if (files.length) onFiles(files);
    });
    inputEl.addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      if (files.length) onFiles(files);
    });
  }

  // ---------------- OPTIMIZE (Compress PDF) ----------------
  function renderOptimizeCard() {
    const card = document.getElementById("optimizeCard");
    card.innerHTML = `
      <input type="file" id="compressInput" accept="application/pdf,.pdf" hidden />
      <div class="dropzone" id="compressDrop">
        <strong id="compressLabel">Drop a PDF here or click to select</strong>
        <span>Supports PDFs up to 100 MB</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:18px;">
        <label class="info-banner" style="cursor:pointer;">
          <input type="radio" name="compLevel" value="low" /> <strong>Low Compression</strong><br/><span style="color:var(--text-muted);font-size:0.78rem;">Highest quality, subtle reduction</span>
        </label>
        <label class="info-banner" style="cursor:pointer;">
          <input type="radio" name="compLevel" value="medium" checked /> <strong>Recommended</strong><br/><span style="color:var(--text-muted);font-size:0.78rem;">Balanced size &amp; crisp readability</span>
        </label>
        <label class="info-banner" style="cursor:pointer;">
          <input type="radio" name="compLevel" value="high" /> <strong>High Compression</strong><br/><span style="color:var(--text-muted);font-size:0.78rem;">Smallest file size for email/web</span>
        </label>
      </div>
      <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-primary btn-lg" id="compressBtn" disabled>⤢ Compress PDF</button>
      </div>
      <div id="compressResult"></div>
    `;
    let selectedFile = null;
    bindDrop(document.getElementById("compressDrop"), document.getElementById("compressInput"), (files) => {
      selectedFile = files[0];
      document.getElementById("compressLabel").textContent = `Selected: ${selectedFile.name} (${formatBytes(selectedFile.size)})`;
      document.getElementById("compressBtn").disabled = false;
    });
    document.getElementById("compressBtn").onclick = async () => {
      if (!selectedFile) return;
      const level = document.querySelector("input[name='compLevel']:checked").value;
      loading(true, "Optimizing & compressing PDF...");
      try {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("level", level);
        const res = await fetch("/api/optimize/compress", { method: "POST", body: fd });
        if (!res.ok) throw new Error((await res.json()).detail || "Compression failed");
        const report = JSON.parse(res.headers.get("X-Report") || "{}");
        const blob = await res.blob();
        document.getElementById("compressResult").innerHTML = `
          <div class="stat-row">
            <div class="stat-box"><small>Original Size</small><strong>${formatBytes(report.original_size)}</strong></div>
            <div class="stat-box"><small>Compressed Size</small><strong>${formatBytes(report.compressed_size)}</strong></div>
            <div class="stat-box"><small>Space Saved</small><strong style="color:var(--success);">${report.saved_percent ?? 0}%</strong></div>
          </div>
          <div class="result-banner">
            <div><strong>✓ Compression Complete</strong><div style="font-size:0.8rem;color:var(--text-muted);">Saved ${formatBytes(report.saved_bytes || 0)}</div></div>
            <button class="btn btn-success btn-sm" id="dlCompressedBtn">⬇ Download PDF</button>
          </div>
        `;
        document.getElementById("dlCompressedBtn").onclick = () => downloadBlob(blob, "compressed-" + selectedFile.name);
        toast(`Compressed! Saved ${report.saved_percent ?? 0}%`, "success");
      } catch (err) {
        toast(err.message, "error");
      } finally {
        loading(false);
      }
    };
  }

  // ---------------- CONVERT ----------------
  const CONVERT_TABS = [
    ["jpg-to-pdf", "JPG to PDF"],
    ["word-to-pdf", "WORD to PDF"],
    ["ppt-to-pdf", "PPT to PDF"],
    ["excel-to-pdf", "EXCEL to PDF"],
    ["html-to-pdf", "HTML to PDF"],
    ["scan-to-pdf", "Scan to PDF"],
    ["pdf-to-jpg", "PDF to JPG"],
    ["pdf-to-word", "PDF to WORD"],
    ["pdf-to-ppt", "PDF to PPT"],
    ["pdf-to-excel", "PDF to EXCEL"],
  ];

  function renderConvertTabs() {
    document.getElementById("convertTabs").innerHTML = CONVERT_TABS.map(
      ([id, label]) =>
        `<button class="panel-tab ${ui.convertTab === id ? "active" : ""}" onclick="App.selectSubTab('convert','${id}')">${label}</button>`
    ).join("");
  }

  function renderConvertCard() {
    const card = document.getElementById("convertCard");
    const t = ui.convertTab;

    if (t === "jpg-to-pdf") {
      card.innerHTML = `
        <input type="file" id="jpgInput" accept="image/*" multiple hidden />
        <div class="dropzone" id="jpgDrop">
          <strong>Drop JPG, PNG or WEBP images here</strong>
          <span>Select multiple images to assemble into a single PDF</span>
        </div>
        <div class="file-queue" id="jpgQueue"></div>
        <div class="row-2" style="margin-top:16px;max-width:520px;">
          <div class="form-group">
            <label>Page Size</label>
            <select class="input" id="jpgSize"><option value="a4">A4</option><option value="letter">Letter</option><option value="fit">Fit to Image</option></select>
          </div>
          <div class="form-group">
            <label>Orientation</label>
            <select class="input" id="jpgOrient"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
          </div>
        </div>
        <div style="margin-top:16px;">
          <button class="btn btn-primary btn-lg" id="jpgConvertBtn">Convert Images to PDF</button>
        </div>
      `;
      renderImgQueue("jpgQueue", ui.jpgFiles);
      bindDrop(document.getElementById("jpgDrop"), document.getElementById("jpgInput"), (files) => {
        files.forEach((f) => ui.jpgFiles.push(f));
        renderImgQueue("jpgQueue", ui.jpgFiles);
      });
      document.getElementById("jpgConvertBtn").onclick = async () => {
        if (!ui.jpgFiles.length) return toast("Add at least one image.", "error");
        const fd = new FormData();
        ui.jpgFiles.forEach((f) => fd.append("files", f));
        fd.append("page_size", document.getElementById("jpgSize").value);
        fd.append("orientation", document.getElementById("jpgOrient").value);
        await submitDownload("/api/convert/images-to-pdf", fd, "images-to-pdf.pdf", "Building PDF from images...");
      };
    } else if (t === "scan-to-pdf") {
      card.innerHTML = `
        <input type="file" id="scanInput" accept="image/*" capture="environment" multiple hidden />
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <button class="btn btn-primary" id="startCamBtn">📷 Start Camera Scan</button>
          <button class="btn btn-secondary" onclick="document.getElementById('scanInput').click()">Upload Scanned Photos</button>
          <button class="btn btn-success" id="captureBtn" style="display:none;">Snap Page</button>
          <button class="btn btn-secondary" id="stopCamBtn" style="display:none;">Stop Camera</button>
        </div>
        <video id="scanVideo" autoplay playsinline style="display:none;width:100%;max-width:480px;border-radius:12px;border:1px solid var(--border);margin-bottom:14px;"></video>
        <div class="dropzone" id="scanDrop">
          <strong>Or drop document photos here</strong>
          <span>Auto-enhances contrast &amp; sharpness like a mobile scanner</span>
        </div>
        <div class="file-queue" id="scanQueue"></div>
        <div class="row-2" style="margin-top:16px;max-width:520px;">
          <div class="form-group">
            <label>Scan Filter</label>
            <select class="input" id="scanFilter">
              <option value="enhanced">Enhanced Document (Color)</option>
              <option value="bw">Black &amp; White High Contrast</option>
              <option value="grayscale">Grayscale</option>
              <option value="original">Original Photo</option>
            </select>
          </div>
          <div class="form-group">
            <label>Page Size</label>
            <select class="input" id="scanSize"><option value="a4">A4</option><option value="letter">Letter</option><option value="fit">Fit to Scan</option></select>
          </div>
        </div>
        <div style="margin-top:16px;">
          <button class="btn btn-primary btn-lg" id="scanBuildBtn">Build Scanned PDF</button>
        </div>
      `;
      renderImgQueue("scanQueue", ui.scanImages);
      bindDrop(document.getElementById("scanDrop"), document.getElementById("scanInput"), (files) => {
        files.forEach((f) => ui.scanImages.push(f));
        renderImgQueue("scanQueue", ui.scanImages);
      });
      document.getElementById("startCamBtn").onclick = async () => {
        try {
          ui.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          const v = document.getElementById("scanVideo");
          v.srcObject = ui.camStream;
          v.style.display = "block";
          document.getElementById("captureBtn").style.display = "inline-flex";
          document.getElementById("stopCamBtn").style.display = "inline-flex";
        } catch {
          toast("Camera unavailable or blocked (HTTPS required on EC2 for browser webcam). You can upload photos instead.", "error");
        }
      };
      document.getElementById("captureBtn").onclick = () => {
        const v = document.getElementById("scanVideo");
        const c = document.createElement("canvas");
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext("2d").drawImage(v, 0, 0);
        c.toBlob((blob) => {
          if (blob) {
            ui.scanImages.push(new File([blob], `scan-${ui.scanImages.length + 1}.jpg`, { type: "image/jpeg" }));
            renderImgQueue("scanQueue", ui.scanImages);
            toast(`Captured page ${ui.scanImages.length}!`, "success");
          }
        }, "image/jpeg", 0.92);
      };
      document.getElementById("stopCamBtn").onclick = () => {
        stopCamera();
        document.getElementById("scanVideo").style.display = "none";
        document.getElementById("captureBtn").style.display = "none";
        document.getElementById("stopCamBtn").style.display = "none";
      };
      document.getElementById("scanBuildBtn").onclick = async () => {
        if (!ui.scanImages.length) return toast("Capture or upload at least 1 scan.", "error");
        const fd = new FormData();
        ui.scanImages.forEach((f) => fd.append("files", f));
        fd.append("filter_mode", document.getElementById("scanFilter").value);
        fd.append("page_size", document.getElementById("scanSize").value);
        await submitDownload("/api/convert/scan-to-pdf", fd, "scanned-document.pdf", "Enhancing scans & building PDF...");
      };
    } else if (["word-to-pdf", "ppt-to-pdf", "excel-to-pdf"].includes(t)) {
      const meta = {
        "word-to-pdf": { title: "Word to PDF", accept: ".doc,.docx", hint: "Supports .doc and .docx (uses LibreOffice on EC2)" },
        "ppt-to-pdf": { title: "PowerPoint to PDF", accept: ".ppt,.pptx", hint: "Supports .ppt and .pptx (uses LibreOffice on EC2)" },
        "excel-to-pdf": { title: "Excel to PDF", accept: ".xls,.xlsx,.csv", hint: "Supports .xls, .xlsx & .csv (uses LibreOffice on EC2)" },
      }[t];
      renderSingleFileConverter(card, meta.title, meta.accept, meta.hint, "/api/convert/office-to-pdf", (n) => n.replace(/\.[^.]+$/, "") + ".pdf");
    } else if (t === "html-to-pdf") {
      card.innerHTML = `
        <input type="file" id="htmlFileInput" accept=".html,.htm" hidden />
        <div class="form-group">
          <label>Paste HTML Content <button class="btn btn-secondary btn-sm" onclick="document.getElementById('htmlFileInput').click()">Upload .html File</button></label>
          <textarea class="input" id="htmlEditor" style="min-height:220px;font-family:monospace;"><h1>Quarterly Report</h1>
<p>Generated cleanly with <strong>PDF Studio</strong> on EC2.</p>
<table>
  <tr><th>Metric</th><th>Q3</th><th>Q4</th></tr>
  <tr><td>Active Users</td><td>12,400</td><td>18,950</td></tr>
  <tr><td>Conversion</td><td>4.2%</td><td>6.1%</td></tr>
</table></textarea>
        </div>
        <div style="margin-top:16px;">
          <button class="btn btn-primary btn-lg" id="htmlConvertBtn">Convert HTML to PDF</button>
        </div>
      `;
      document.getElementById("htmlFileInput").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        document.getElementById("htmlEditor").value = await f.text();
        toast(`Loaded ${f.name}`, "success");
      };
      document.getElementById("htmlConvertBtn").onclick = async () => {
        const fd = new FormData();
        fd.append("html", document.getElementById("htmlEditor").value);
        await submitDownload("/api/convert/html-to-pdf", fd, "html-document.pdf", "Rendering HTML to PDF...");
      };
    } else if (t === "pdf-to-jpg") {
      card.innerHTML = `
        <input type="file" id="p2jInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="p2jDrop">
          <strong id="p2jLabel">Drop a PDF to export pages as JPG images</strong>
          <span>Creates a ZIP archive with instant thumbnail previews</span>
        </div>
        <div class="row-2" style="margin-top:16px;max-width:520px;">
          <div class="form-group">
            <label>Resolution (DPI) <span class="val" id="dpiVal">150</span></label>
            <input type="range" id="p2jDpi" min="72" max="300" value="150" oninput="document.getElementById('dpiVal').textContent=this.value" />
          </div>
          <div class="form-group">
            <label>JPEG Quality <span class="val" id="qualVal">88%</span></label>
            <input type="range" id="p2jQual" min="50" max="98" value="88" oninput="document.getElementById('qualVal').textContent=this.value+'%'" />
          </div>
        </div>
        <div style="margin-top:16px;"><button class="btn btn-primary btn-lg" id="p2jBtn" disabled>Convert PDF to JPG</button></div>
        <div id="p2jResult"></div>
      `;
      let selFile = null;
      bindDrop(document.getElementById("p2jDrop"), document.getElementById("p2jInput"), (files) => {
        selFile = files[0];
        document.getElementById("p2jLabel").textContent = `Selected: ${selFile.name} (${formatBytes(selFile.size)})`;
        document.getElementById("p2jBtn").disabled = false;
      });
      document.getElementById("p2jBtn").onclick = async () => {
        loading(true, "Rendering PDF pages to JPG...");
        try {
          const fd = new FormData();
          fd.append("file", selFile);
          fd.append("dpi", document.getElementById("p2jDpi").value);
          fd.append("quality", document.getElementById("p2jQual").value);
          const res = await fetch("/api/convert/pdf-to-jpg", { method: "POST", body: fd });
          if (!res.ok) throw new Error((await res.json()).detail || "Conversion failed");
          const data = await res.json();
          const bin = Uint8Array.from(atob(data.zip_base64), (c) => c.charCodeAt(0));
          const zipBlob = new Blob([bin], { type: "application/zip" });
          document.getElementById("p2jResult").innerHTML = `
            <div class="result-banner">
              <div><strong>✓ Ready (${data.previews.length} preview${data.previews.length === 1 ? "" : "s"})</strong><div style="font-size:0.8rem;color:var(--text-muted);">ZIP size: ${formatBytes(data.size_bytes)}</div></div>
              <button class="btn btn-success btn-sm" id="dlZipBtn">⬇ Download JPG ZIP</button>
            </div>
            <div class="preview-strip">${data.previews.map((src, i) => `<img src="${src}" alt="Page ${i + 1}" />`).join("")}</div>
          `;
          document.getElementById("dlZipBtn").onclick = () => downloadBlob(zipBlob, data.filename);
          toast("PDF exported to JPG images!", "success");
        } catch (err) {
          toast(err.message, "error");
        } finally {
          loading(false);
        }
      };
    } else if (t === "pdf-to-word") {
      renderSingleFileConverter(card, "PDF to Word (.docx)", "application/pdf,.pdf", "Converts PDF layout & text into editable Microsoft Word format", "/api/convert/pdf-to-word", (n) => n.replace(/\.[^.]+$/, "") + ".docx");
    } else if (t === "pdf-to-ppt") {
      renderSingleFileConverter(card, "PDF to PowerPoint (.pptx)", "application/pdf,.pdf", "Converts every PDF page into a crisp full-bleed slide", "/api/convert/pdf-to-pptx", (n) => n.replace(/\.[^.]+$/, "") + ".pptx");
    } else if (t === "pdf-to-excel") {
      renderSingleFileConverter(card, "PDF to Excel (.xlsx)", "application/pdf,.pdf", "Extracts tables & structured rows into Excel worksheets", "/api/convert/pdf-to-excel", (n) => n.replace(/\.[^.]+$/, "") + ".xlsx");
    }
  }

  function renderImgQueue(mountId, arr) {
    const el = document.getElementById(mountId);
    if (!el) return;
    el.innerHTML = arr
      .map(
        (f, i) => `
      <div class="queue-item">
        <div class="queue-item-left"><span class="queue-index">${i + 1}</span><span class="queue-name">${escapeHtml(f.name)}</span></div>
        <div class="thumb-actions">
          <span class="queue-size" style="margin-right:6px;">${formatBytes(f.size)}</span>
          <button class="mini-btn danger" onclick="App.removeQueueImg('${mountId}', ${i})">✕</button>
        </div>
      </div>`
      )
      .join("");
  }

  function removeQueueImg(mountId, idx) {
    const arr = mountId === "scanQueue" ? ui.scanImages : ui.jpgFiles;
    arr.splice(idx, 1);
    renderImgQueue(mountId, arr);
  }

  function stopCamera() {
    if (ui.camStream) {
      ui.camStream.getTracks().forEach((tr) => tr.stop());
      ui.camStream = null;
    }
  }

  function renderSingleFileConverter(card, title, accept, hint, endpoint, renameFn) {
    card.innerHTML = `
      <input type="file" id="sfcInput" accept="${accept}" hidden />
      <div class="dropzone" id="sfcDrop">
        <strong id="sfcLabel">Drop a file here for ${title}</strong>
        <span>${hint}</span>
      </div>
      <div style="margin-top:16px;">
        <button class="btn btn-primary btn-lg" id="sfcBtn" disabled>Convert Now</button>
      </div>
    `;
    let file = null;
    bindDrop(document.getElementById("sfcDrop"), document.getElementById("sfcInput"), (files) => {
      file = files[0];
      document.getElementById("sfcLabel").textContent = `Selected: ${file.name} (${formatBytes(file.size)})`;
      document.getElementById("sfcBtn").disabled = false;
    });
    document.getElementById("sfcBtn").onclick = async () => {
      if (!file) return;
      const fd = new FormData();
      fd.append("file", file);
      await submitDownload(endpoint, fd, renameFn(file.name), `Converting via ${title}...`);
    };
  }

  async function submitDownload(url, formData, filename, msg) {
    loading(true, msg);
    try {
      const res = await fetch(url, { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Conversion failed." }));
        throw new Error(err.detail || "Conversion failed.");
      }
      const blob = await res.blob();
      downloadBlob(blob, filename);
      toast(`Success! Downloaded ${filename}`, "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      loading(false);
    }
  }

  // ---------------- SECURITY ----------------
  const SECURITY_TABS = [
    ["sign", "Sign PDF"],
    ["protect", "Protect PDF"],
    ["unlock", "Unlock PDF"],
    ["compare", "Compare PDF"],
  ];

  function renderSecurityTabs() {
    document.getElementById("securityTabs").innerHTML = SECURITY_TABS.map(
      ([id, label]) =>
        `<button class="panel-tab ${ui.securityTab === id ? "active" : ""}" onclick="App.selectSubTab('security','${id}')">${label}</button>`
    ).join("");
  }

  function renderSecurityCard() {
    const card = document.getElementById("securityCard");
    const t = ui.securityTab;

    if (t === "unlock") {
      card.innerHTML = `
        <input type="file" id="unlockInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="unlockDrop"><strong id="unlockLabel">Drop encrypted PDF here</strong><span>Removes password protection when authorized</span></div>
        <div class="form-group" style="max-width:380px;margin-top:16px;">
          <label>PDF Password</label>
          <input type="password" class="input" id="unlockPw" placeholder="Enter password to unlock" />
        </div>
        <button class="btn btn-primary btn-lg" style="margin-top:14px;" id="unlockBtn" disabled>🔓 Unlock &amp; Download PDF</button>
      `;
      let f = null;
      bindDrop(document.getElementById("unlockDrop"), document.getElementById("unlockInput"), (files) => {
        f = files[0];
        document.getElementById("unlockLabel").textContent = `Selected: ${f.name}`;
        document.getElementById("unlockBtn").disabled = false;
      });
      document.getElementById("unlockBtn").onclick = async () => {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("password", document.getElementById("unlockPw").value);
        await submitDownload("/api/security/unlock", fd, "unlocked-" + f.name, "Decrypting PDF...");
      };
    } else if (t === "protect") {
      card.innerHTML = `
        <input type="file" id="protInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="protDrop"><strong id="protLabel">Drop PDF to encrypt with AES-256</strong><span>Lock viewing, printing, copying or editing</span></div>
        <div class="row-2" style="max-width:560px;margin-top:16px;">
          <div class="form-group"><label>Open Password (required)</label><input type="password" class="input" id="protUser" placeholder="Strong password" /></div>
          <div class="form-group"><label>Owner Password (optional)</label><input type="password" class="input" id="protOwner" placeholder="Same as open password" /></div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:14px;">
          <label class="checkbox-row"><input type="checkbox" id="permPrint" checked /><span>Allow Printing</span></label>
          <label class="checkbox-row"><input type="checkbox" id="permCopy" checked /><span>Allow Copy Text</span></label>
          <label class="checkbox-row"><input type="checkbox" id="permMod" /><span>Allow Modifying</span></label>
        </div>
        <button class="btn btn-primary btn-lg" style="margin-top:16px;" id="protBtn" disabled>🛡 Protect &amp; Download PDF</button>
      `;
      let f = null;
      bindDrop(document.getElementById("protDrop"), document.getElementById("protInput"), (files) => {
        f = files[0];
        document.getElementById("protLabel").textContent = `Selected: ${f.name}`;
        document.getElementById("protBtn").disabled = false;
      });
      document.getElementById("protBtn").onclick = async () => {
        const pw = document.getElementById("protUser").value;
        if (!pw) return toast("Enter a password first.", "error");
        const fd = new FormData();
        fd.append("file", f);
        fd.append("user_password", pw);
        fd.append("owner_password", document.getElementById("protOwner").value);
        fd.append("allow_print", String(document.getElementById("permPrint").checked));
        fd.append("allow_copy", String(document.getElementById("permCopy").checked));
        fd.append("allow_modify", String(document.getElementById("permMod").checked));
        await submitDownload("/api/security/protect", fd, "protected-" + f.name, "Encrypting PDF with AES-256...");
      };
    } else if (t === "sign") {
      renderSignUI(card);
    } else if (t === "compare") {
      renderCompareUI(card);
    }
  }

  function renderSignUI(card) {
    card.innerHTML = `
      <input type="file" id="signPdfInput" accept="application/pdf,.pdf" hidden />
      <input type="file" id="signImgInput" accept="image/*" hidden />
      <div class="compare-grid" style="grid-template-columns:minmax(260px, 340px) minmax(0, 1fr);">
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div class="dropzone" id="signPdfDrop" style="padding:20px 14px;">
            <strong id="signPdfLabel">${ui.signPdfFile ? escapeHtml(ui.signPdfFile.name) : "1. Upload PDF to Sign"}</strong>
            <span>Click to pick PDF</span>
          </div>
          <div class="panel-tabs" style="margin-bottom:0;">
            <button class="panel-tab ${ui.signMode === "draw" ? "active" : ""}" style="padding:6px 12px;font-size:0.78rem;" onclick="App.setSignMode('draw')">Draw</button>
            <button class="panel-tab ${ui.signMode === "type" ? "active" : ""}" style="padding:6px 12px;font-size:0.78rem;" onclick="App.setSignMode('type')">Type</button>
            <button class="panel-tab ${ui.signMode === "upload" ? "active" : ""}" style="padding:6px 12px;font-size:0.78rem;" onclick="App.setSignMode('upload')">Upload</button>
          </div>
          ${
            ui.signMode === "draw"
              ? `
            <div class="sig-pad-wrap"><canvas id="sigPad" width="320" height="140"></canvas></div>
            <div class="row-2">
              <button class="btn btn-secondary btn-sm" id="clearSigBtn">Clear</button>
              <button class="btn btn-primary btn-sm" id="useSigBtn">Use Signature</button>
            </div>`
              : ui.signMode === "type"
              ? `
            <input class="input" id="typedSigText" placeholder="Your full name..." value="A. Sharma" />
            <input type="color" id="typedSigColor" value="#1e3a8a" />
            <button class="btn btn-primary btn-sm" id="genTypedSigBtn">Generate Signature</button>`
              : `
            <button class="btn btn-secondary" onclick="document.getElementById('signImgInput').click()">Upload Signature PNG/JPG</button>`
          }
          <div class="form-group">
            <label>Signature Size <span class="val">${Math.round(ui.signPos.w * 100)}%</span></label>
            <input type="range" min="14" max="55" value="${Math.round(ui.signPos.w * 100)}" oninput="App.resizeSign(Number(this.value));this.previousElementSibling.querySelector('.val').textContent=this.value+'%'" />
          </div>
          <button class="btn btn-success btn-lg" id="applySignBtn" ${ui.signPdfFile && ui.signDataUrl ? "" : "disabled"}>✒ Sign &amp; Download PDF</button>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;background:var(--bg);border-radius:12px;padding:16px;min-height:360px;">
          ${
            ui.signPageUrl
              ? `
            <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;font-weight:600;">Drag your signature box to the exact spot on the page</div>
            <div class="canvas-frame" id="signStage" style="width:min(460px,100%);">
              <img class="page-img" src="${ui.signPageUrl}" alt="Sign page" />
              ${
                ui.signDataUrl
                  ? `<div class="sig-draggable" id="sigDragBox" style="left:${ui.signPos.x * 100}%;top:${ui.signPos.y * 100}%;width:${ui.signPos.w * 100}%;height:${ui.signPos.h * 100}%;"><img src="${ui.signDataUrl}" alt="Signature" /></div>`
                  : ""
              }
            </div>
            <div class="page-nav">
              <button class="btn btn-secondary btn-sm" ${ui.signPageIndex <= 0 ? "disabled" : ""} onclick="App.signGoPage(${ui.signPageIndex - 1})">← Prev</button>
              <span style="font-size:0.82rem;font-weight:700;">Page ${ui.signPageIndex + 1} / ${ui.signPageCount}</span>
              <button class="btn btn-secondary btn-sm" ${ui.signPageIndex >= ui.signPageCount - 1 ? "disabled" : ""} onclick="App.signGoPage(${ui.signPageIndex + 1})">Next →</button>
            </div>`
              : `<div class="info-banner" style="margin:auto;">Upload a PDF on the left to preview and place your signature interactively.</div>`
          }
        </div>
      </div>
    `;

    bindDrop(document.getElementById("signPdfDrop"), document.getElementById("signPdfInput"), async (files) => {
      ui.signPdfFile = files[0];
      ui.signPageIndex = 0;
      await loadSignPage();
    });

    document.getElementById("signImgInput").onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        ui.signDataUrl = r.result;
        renderSecurityCard();
      };
      r.readAsDataURL(f);
    };

    if (ui.signMode === "draw") {
      const pad = document.getElementById("sigPad");
      const ctx = pad.getContext("2d");
      ctx.strokeStyle = "#1e3a8a";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      let drawing = false;
      const getPt = (e) => {
        const r = pad.getBoundingClientRect();
        return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height)];
      };
      pad.onpointerdown = (e) => { drawing = true; const [x, y] = getPt(e); ctx.beginPath(); ctx.moveTo(x, y); };
      pad.onpointermove = (e) => { if (!drawing) return; const [x, y] = getPt(e); ctx.lineTo(x, y); ctx.stroke(); };
      pad.onpointerup = () => { drawing = false; };
      document.getElementById("clearSigBtn").onclick = () => ctx.clearRect(0, 0, pad.width, pad.height);
      document.getElementById("useSigBtn").onclick = () => {
        ui.signDataUrl = pad.toDataURL("image/png");
        renderSecurityCard();
        toast("Signature ready! Drag it into position on the PDF.", "success");
      };
    } else if (ui.signMode === "type") {
      document.getElementById("genTypedSigBtn").onclick = () => {
        const txt = document.getElementById("typedSigText").value.trim() || "Signature";
        const col = document.getElementById("typedSigColor").value;
        const c = document.createElement("canvas");
        c.width = 480; c.height = 150;
        const ctx = c.getContext("2d");
        ctx.font = "italic 64px Georgia, 'Times New Roman', serif";
        ctx.fillStyle = col;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, 240, 75);
        ui.signDataUrl = c.toDataURL("image/png");
        renderSecurityCard();
      };
    }

    // Bind draggable signature box
    const dragBox = document.getElementById("sigDragBox");
    const stage = document.getElementById("signStage");
    if (dragBox && stage) {
      let dragging = false;
      let offX = 0, offY = 0;
      dragBox.onpointerdown = (e) => {
        dragging = true;
        const br = dragBox.getBoundingClientRect();
        offX = e.clientX - br.left;
        offY = e.clientY - br.top;
        dragBox.setPointerCapture?.(e.pointerId);
      };
      dragBox.onpointermove = (e) => {
        if (!dragging) return;
        const sr = stage.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1 - ui.signPos.w, (e.clientX - sr.left - offX) / sr.width));
        const ny = Math.max(0, Math.min(1 - ui.signPos.h, (e.clientY - sr.top - offY) / sr.height));
        ui.signPos.x = nx;
        ui.signPos.y = ny;
        dragBox.style.left = `${nx * 100}%`;
        dragBox.style.top = `${ny * 100}%`;
      };
      dragBox.onpointerup = () => { dragging = false; };
    }

    document.getElementById("applySignBtn").onclick = async () => {
      const fd = new FormData();
      fd.append("file", ui.signPdfFile);
      fd.append("signature_data_url", ui.signDataUrl);
      fd.append("page_index", String(ui.signPageIndex));
      fd.append("x", String(ui.signPos.x));
      fd.append("y", String(ui.signPos.y));
      fd.append("width", String(ui.signPos.w));
      fd.append("height", String(ui.signPos.h));
      await submitDownload("/api/security/sign", fd, "signed-" + ui.signPdfFile.name, "Embedding signature into PDF...");
    };
  }

  async function loadSignPage() {
    if (!ui.signPdfFile) return;
    loading(true, "Loading PDF preview...");
    try {
      const infoFd = new FormData();
      infoFd.append("file", ui.signPdfFile);
      infoFd.append("include_thumbnails", "false");
      const infoRes = await fetch("/api/pdf/info", { method: "POST", body: infoFd });
      if (!infoRes.ok) throw new Error("Failed to read PDF.");
      const info = await infoRes.json();
      ui.signPageCount = info.page_count;

      const rFd = new FormData();
      rFd.append("file", ui.signPdfFile);
      rFd.append("page_index", String(ui.signPageIndex));
      rFd.append("dpi", "120");
      const rRes = await fetch("/api/pdf/render-page", { method: "POST", body: rFd });
      ui.signPageUrl = URL.createObjectURL(await rRes.blob());
      renderSecurityCard();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      loading(false);
    }
  }

  function setSignMode(mode) { ui.signMode = mode; renderSecurityCard(); }
  function signGoPage(idx) { ui.signPageIndex = idx; loadSignPage(); }
  function resizeSign(pct) {
    ui.signPos.w = pct / 100;
    ui.signPos.h = ui.signPos.w * 0.36;
    const box = document.getElementById("sigDragBox");
    if (box) {
      box.style.width = `${ui.signPos.w * 100}%`;
      box.style.height = `${ui.signPos.h * 100}%`;
    }
  }

  function renderCompareUI(card) {
    card.innerHTML = `
      <input type="file" id="cmpAInput" accept="application/pdf,.pdf" hidden />
      <input type="file" id="cmpBInput" accept="application/pdf,.pdf" hidden />
      <div class="row-2">
        <div class="dropzone" id="cmpADrop"><strong id="cmpALabel">Original PDF (Document A)</strong><span>Drop or click</span></div>
        <div class="dropzone" id="cmpBDrop"><strong id="cmpBLabel">Modified PDF (Document B)</strong><span>Drop or click</span></div>
      </div>
      <div style="margin-top:16px;"><button class="btn btn-primary btn-lg" id="cmpBtn" disabled>⇄ Compare PDFs</button></div>
      <div id="cmpResult"></div>
    `;
    let fileA = null, fileB = null;
    const check = () => { document.getElementById("cmpBtn").disabled = !(fileA && fileB); };
    bindDrop(document.getElementById("cmpADrop"), document.getElementById("cmpAInput"), (fs) => { fileA = fs[0]; document.getElementById("cmpALabel").textContent = `A: ${fileA.name}`; check(); });
    bindDrop(document.getElementById("cmpBDrop"), document.getElementById("cmpBInput"), (fs) => { fileB = fs[0]; document.getElementById("cmpBLabel").textContent = `B: ${fileB.name}`; check(); });

    document.getElementById("cmpBtn").onclick = async () => {
      loading(true, "Comparing text & pixels across PDFs...");
      try {
        const fd = new FormData();
        fd.append("file_a", fileA);
        fd.append("file_b", fileB);
        const res = await fetch("/api/security/compare", { method: "POST", body: fd });
        if (!res.ok) throw new Error((await res.json()).detail || "Compare failed");
        const data = await res.json();
        const diffHtml = data.diff_lines
          .map((l) => {
            const esc = escapeHtml(l);
            if (l.startsWith("+")) return `<div class="diff-add">${esc}</div>`;
            if (l.startsWith("-")) return `<div class="diff-del">${esc}</div>`;
            if (l.startsWith("@@") || l.startsWith("---") || l.startsWith("+++")) return `<div class="diff-hdr">${esc}</div>`;
            return `<div>${esc}</div>`;
          })
          .join("");
        document.getElementById("cmpResult").innerHTML = `
          <div class="stat-row">
            <div class="stat-box"><small>Pages (A / B)</small><strong>${data.pages_a} / ${data.pages_b}</strong></div>
            <div class="stat-box"><small>Lines Added</small><strong style="color:var(--success);">+${data.added_lines}</strong></div>
            <div class="stat-box"><small>Lines Removed</small><strong style="color:var(--accent);">-${data.removed_lines}</strong></div>
          </div>
          ${data.page_diffs
            .map(
              (p) => `
            <div style="margin-top:16px;">
              <strong style="font-size:0.86rem;">Page ${p.page} — <span style="color:${p.diff_percent > 0 ? "var(--accent)" : "var(--success)"};">${p.diff_percent}% pixel difference</span></strong>
              <div class="compare-grid" style="margin-top:8px;">
                ${p.image_a ? `<div class="compare-pane"><div class="compare-pane-head">Document A</div><img src="${p.image_a}" /></div>` : ""}
                ${p.image_b ? `<div class="compare-pane"><div class="compare-pane-head">Document B</div><img src="${p.image_b}" /></div>` : ""}
                ${p.image_diff ? `<div class="compare-pane"><div class="compare-pane-head">Visual Diff Highlight</div><img src="${p.image_diff}" /></div>` : ""}
              </div>
            </div>`
            )
            .join("")}
          ${data.diff_lines.length ? `<div class="diff-code">${diffHtml}</div>` : `<div class="info-banner" style="margin-top:14px;">No text differences detected between the two PDFs.</div>`}
        `;
        toast("Comparison complete!", "success");
      } catch (err) {
        toast(err.message, "error");
      } finally {
        loading(false);
      }
    };
  }

  // ---------------- INTELLIGENCE ----------------
  const INTEL_TABS = [
    ["summarize", "AI Summarizer"],
    ["translate", "Translate PDF"],
    ["markdown", "PDF to Markdown"],
  ];

  function renderIntelTabs() {
    document.getElementById("intelTabs").innerHTML = INTEL_TABS.map(
      ([id, label]) =>
        `<button class="panel-tab ${ui.intelTab === id ? "active" : ""}" onclick="App.selectSubTab('intelligence','${id}')">${label}</button>`
    ).join("");
  }

  function renderIntelCard() {
    const card = document.getElementById("intelCard");
    const t = ui.intelTab;

    if (t === "summarize") {
      card.innerHTML = `
        <input type="file" id="sumInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="sumDrop"><strong id="sumLabel">Drop a PDF to summarize</strong><span>Works with Gemini/OpenAI API keys OR built-in smart extractive engine</span></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:16px;">
          <select class="input" id="sumLen" style="max-width:200px;">
            <option value="short">Short Summary</option>
            <option value="medium" selected>Balanced Summary</option>
            <option value="detailed">Detailed Takeaways</option>
          </select>
          <button class="btn btn-primary btn-lg" id="sumBtn" disabled>✨ Summarize PDF</button>
        </div>
        <div id="sumResult"></div>
      `;
      let f = null;
      bindDrop(document.getElementById("sumDrop"), document.getElementById("sumInput"), (fs) => {
        f = fs[0]; document.getElementById("sumLabel").textContent = `Selected: ${f.name}`; document.getElementById("sumBtn").disabled = false;
      });
      document.getElementById("sumBtn").onclick = async () => {
        loading(true, "Reading & summarizing PDF...");
        try {
          const fd = new FormData();
          fd.append("file", f);
          fd.append("length", document.getElementById("sumLen").value);
          const res = await fetch("/api/ai/summarize", { method: "POST", body: fd });
          if (!res.ok) throw new Error((await res.json()).detail || "Summarization failed");
          const data = await res.json();
          document.getElementById("sumResult").innerHTML = `
            <div class="stat-row">
              <div class="stat-box"><small>Word Count</small><strong>${data.word_count}</strong></div>
              <div class="stat-box"><small>Est. Reading Time</small><strong>${data.reading_minutes} min</strong></div>
              <div class="stat-box"><small>Engine</small><strong style="font-size:0.8rem;">${escapeHtml(data.engine)}</strong></div>
            </div>
            <div class="info-banner" style="margin-top:14px;white-space:pre-wrap;line-height:1.6;">${escapeHtml(data.summary)}</div>
            ${data.bullets?.length ? `<div style="margin-top:14px;"><strong>Key Takeaways:</strong><ul style="padding-left:20px;margin-top:6px;line-height:1.6;font-size:0.9rem;">${data.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul></div>` : ""}
            ${data.keywords?.length ? `<div style="margin-top:12px;"><strong style="font-size:0.84rem;">Top Topics:</strong><div class="pill-list">${data.keywords.map((k) => `<span class="pill">${escapeHtml(k)}</span>`).join("")}</div></div>` : ""}
          `;
          toast("Summary generated!", "success");
        } catch (err) {
          toast(err.message, "error");
        } finally {
          loading(false);
        }
      };
    } else if (t === "translate") {
      const langs = [
        ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["hi", "Hindi"],
        ["mr", "Marathi"], ["gu", "Gujarati"], ["ta", "Tamil"], ["pt", "Portuguese"],
        ["it", "Italian"], ["ja", "Japanese"], ["zh-CN", "Chinese (Simplified)"],
        ["ar", "Arabic"], ["ru", "Russian"], ["ko", "Korean"],
      ];
      card.innerHTML = `
        <input type="file" id="trInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="trDrop"><strong id="trLabel">Drop a PDF to translate</strong><span>Supports 14 languages with downloadable translated PDF</span></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:16px;">
          <select class="input" id="trLang" style="max-width:240px;">
            ${langs.map(([c, n]) => `<option value="${c}" data-name="${n}">${n}</option>`).join("")}
          </select>
          <button class="btn btn-primary btn-lg" id="trBtn" disabled>文 Translate PDF</button>
        </div>
        <div id="trResult"></div>
      `;
      let f = null;
      bindDrop(document.getElementById("trDrop"), document.getElementById("trInput"), (fs) => {
        f = fs[0]; document.getElementById("trLabel").textContent = `Selected: ${f.name}`; document.getElementById("trBtn").disabled = false;
      });
      document.getElementById("trBtn").onclick = async () => {
        const sel = document.getElementById("trLang");
        const langName = sel.options[sel.selectedIndex].dataset.name;
        loading(true, `Translating PDF to ${langName}...`);
        try {
          const fd = new FormData();
          fd.append("file", f);
          fd.append("target_lang", sel.value);
          fd.append("lang_name", langName);
          const res = await fetch("/api/ai/translate", { method: "POST", body: fd });
          if (!res.ok) throw new Error((await res.json()).detail || "Translation failed");
          const data = await res.json();
          ui.lastTranslation = data.translated_text;
          ui.lastTranslateLang = langName;
          document.getElementById("trResult").innerHTML = `
            <div class="result-banner">
              <div><strong>✓ Translated to ${escapeHtml(langName)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">Engine: ${escapeHtml(data.engine)}</div></div>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-secondary btn-sm" onclick="App.copyText(App.getLastTrans())">Copy</button>
                <button class="btn btn-success btn-sm" onclick="App.exportTranslationPdf()">⬇ Download PDF</button>
              </div>
            </div>
            <div class="md-split">
              <div class="md-preview"><strong>Original Preview</strong><hr/><div style="white-space:pre-wrap;font-size:0.86rem;">${escapeHtml(data.original_preview)}</div></div>
              <div class="md-preview"><strong>${escapeHtml(langName)} Translation</strong><hr/><div style="white-space:pre-wrap;font-size:0.86rem;">${escapeHtml(data.translated_text)}</div></div>
            </div>
          `;
          toast("Translation complete!", "success");
        } catch (err) {
          toast(err.message, "error");
        } finally {
          loading(false);
        }
      };
    } else if (t === "markdown") {
      card.innerHTML = `
        <input type="file" id="mdInput" accept="application/pdf,.pdf" hidden />
        <div class="dropzone" id="mdDrop"><strong id="mdLabel">Drop a PDF to convert to Markdown</strong><span>Detects headings, bold/italic styles, bullets &amp; page dividers</span></div>
        <div style="margin-top:16px;"><button class="btn btn-primary btn-lg" id="mdBtn" disabled>M↓ Convert to Markdown</button></div>
        <div id="mdResult"></div>
      `;
      let f = null;
      bindDrop(document.getElementById("mdDrop"), document.getElementById("mdInput"), (fs) => {
        f = fs[0]; document.getElementById("mdLabel").textContent = `Selected: ${f.name}`; document.getElementById("mdBtn").disabled = false;
      });
      document.getElementById("mdBtn").onclick = async () => {
        loading(true, "Extracting structured Markdown...");
        try {
          const fd = new FormData();
          fd.append("file", f);
          const res = await fetch("/api/ai/pdf-to-markdown", { method: "POST", body: fd });
          if (!res.ok) throw new Error((await res.json()).detail || "Conversion failed");
          const data = await res.json();
          ui.lastMarkdown = data.markdown;
          document.getElementById("mdResult").innerHTML = `
            <div class="result-banner">
              <div><strong>✓ Extracted ${data.page_count} page(s) · ${data.word_count} words</strong></div>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-secondary btn-sm" onclick="App.copyText(document.getElementById('mdRaw').value)">Copy .md</button>
                <button class="btn btn-success btn-sm" onclick="App.downloadMarkdown()">⬇ Download .md</button>
              </div>
            </div>
            <div class="md-split">
              <textarea class="input" id="mdRaw" style="min-height:380px;font-family:monospace;font-size:0.82rem;" oninput="document.getElementById('mdRendered').innerHTML=App.renderSimpleMd(this.value)">${escapeHtml(data.markdown)}</textarea>
              <div class="md-preview" id="mdRendered">${renderSimpleMd(data.markdown)}</div>
            </div>
          `;
          toast("Markdown generated!", "success");
        } catch (err) {
          toast(err.message, "error");
        } finally {
          loading(false);
        }
      };
    }
  }

  function renderSimpleMd(md) {
    const lines = escapeHtml(md).split("\n");
    let out = "";
    let inList = false;
    const inline = (s) =>
      s
        .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>");
    lines.forEach((raw) => {
      const l = raw.trim();
      if (l.startsWith("&lt;!--")) return;
      if (l === "---") { if (inList) { out += "</ul>"; inList = false; } out += "<hr/>"; return; }
      if (l.startsWith("### ")) { if (inList) { out += "</ul>"; inList = false; } out += `<h3>${inline(l.slice(4))}</h3>`; }
      else if (l.startsWith("## ")) { if (inList) { out += "</ul>"; inList = false; } out += `<h2>${inline(l.slice(3))}</h2>`; }
      else if (l.startsWith("# ")) { if (inList) { out += "</ul>"; inList = false; } out += `<h1>${inline(l.slice(2))}</h1>`; }
      else if (l.startsWith("- ")) { if (!inList) { out += "<ul>"; inList = true; } out += `<li>${inline(l.slice(2))}</li>`; }
      else if (!l) { if (inList) { out += "</ul>"; inList = false; } }
      else { if (inList) { out += "</ul>"; inList = false; } out += `<p>${inline(l)}</p>`; }
    });
    if (inList) out += "</ul>";
    return out;
  }

  function copyText(txt) {
    navigator.clipboard.writeText(txt || "").then(() => toast("Copied to clipboard!", "success"));
  }

  function downloadMarkdown() {
    const val = document.getElementById("mdRaw")?.value || ui.lastMarkdown;
    downloadBlob(new Blob([val], { type: "text/markdown;charset=utf-8" }), "document.md");
  }

  async function exportTranslationPdf() {
    loading(true, "Generating translated PDF...");
    try {
      const res = await fetch("/api/ai/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: ui.lastTranslation, title: `Translated Document (${ui.lastTranslateLang})` }),
      });
      if (!res.ok) throw new Error("Failed to export PDF");
      downloadBlob(await res.blob(), "translated-document.pdf");
      toast("Translated PDF downloaded!", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      loading(false);
    }
  }

  return {
    init,
    navigate,
    openEditorTool,
    selectSubTab,
    runCatalog,
    escapeHtml,
    formatBytes,
    downloadBlob,
    loading,
    toast,
    removeQueueImg,
    setSignMode,
    signGoPage,
    resizeSign,
    renderSimpleMd,
    iconSvg,
    registerRecentFile,
    copyText,
    downloadMarkdown,
    exportTranslationPdf,
    getLastTrans: () => ui.lastTranslation,
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  window.authReady.then((authenticated) => {
    if (authenticated) App.init();
  });
});
