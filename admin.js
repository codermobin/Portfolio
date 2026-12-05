(() => {
  "use strict";
  const config = window.PORTFOLIO_GITHUB;
  const apiRoot = "https://api.github.com/repos/" + encodeURIComponent(config.owner) + "/" + encodeURIComponent(config.repository);
  const maxFileSize = 15 * 1024 * 1024;
  let token = "";
  let data = null;
  let persistedData = null;
  let headSha = "";
  const stagedAssets = new Map();
  const pendingDeletes = new Set();
  const byId = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));

  function status(element, message, isError) {
    element.textContent = message || "";
    element.classList.toggle("error", Boolean(isError));
  }
  async function api(path, options) {
    const request = options || {};
    const headers = {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": "2026-03-10"
    };
    if (request.body) headers["Content-Type"] = "application/json";
    const response = await fetch(apiRoot + (path ? "/" + path : ""), {
      method: request.method || "GET",
      headers,
      body: request.body || undefined
    });
    const raw = await response.text();
    let payload = {};
    try { payload = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) throw new Error(payload.message || ("GitHub returned HTTP " + response.status));
    return payload;
  }
  function decodeBase64(value) {
    const binary = atob(value.replace(/\s/g, ""));
    return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
  }
  function encodeBase64(bytes) {
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
  }
  function safeManagedPath(path) {
    if (typeof path !== "string" || !path || path.includes("\\") || path.split("/").includes("..")) return false;
    if (path === "mdmobin-resume.pdf") return true;
    return /^(certificates|portfolio-assets)\/[A-Za-z0-9._-]+$/.test(path);
  }
  function slug(value) {
    const raw = String(value || "file").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "file";
  }
  function makeAssetPath(folder, file) {
    const extensionMatch = file.name.match(/\.([a-z0-9]{1,8})$/i);
    const extension = extensionMatch ? extensionMatch[1].toLowerCase() : "bin";
    const nonce = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID().slice(0, 8) : String(Date.now());
    return folder + "/" + slug(file.name.replace(/\.[^.]+$/, "")) + "-" + nonce + "." + extension;
  }
  function references() {
    const paths = new Set();
    if (data.resume && data.resume.path) paths.add(data.resume.path);
    (data.projects || []).forEach((item) => { if (item.imagePath) paths.add(item.imagePath); if (item.filePath) paths.add(item.filePath); });
    (data.certificates || []).forEach((item) => { if (item.assetPath) paths.add(item.assetPath); if (item.filePath) paths.add(item.filePath); });
    return paths;
  }
  function cleanupAsset(path) {
    if (!path || !safeManagedPath(path)) return;
    if (references().has(path)) { pendingDeletes.delete(path); return; }
    if (stagedAssets.has(path)) stagedAssets.delete(path);
    else pendingDeletes.add(path);
  }
  function updatePending() {
    if (!data || !persistedData) return;
    const contentChanged = JSON.stringify(data) !== JSON.stringify(persistedData);
    const count = (contentChanged ? 1 : 0) + stagedAssets.size + pendingDeletes.size;
    byId("pendingSummary").textContent = count ? count + " pending change(s): content, " + stagedAssets.size + " upload(s), " + pendingDeletes.size + " deletion(s)." : "No unpublished changes.";
    byId("publishButton").disabled = !count;
  }
  function stageFile(folder, file) {
    if (!file) return "";
    if (file.size > maxFileSize) throw new Error("Keep uploads under 15 MB per file.");
    const path = makeAssetPath(folder, file);
    stagedAssets.set(path, file);
    pendingDeletes.delete(path);
    return path;
  }
  function renderResume() {
    const path = data && data.resume && data.resume.path;
    byId("resumeCurrent").textContent = path ? "Current file: " + path : "No resume is currently published.";
  }
  function fillProfile() {
    const profile = data.profile || {};
    byId("profileRole").value = profile.role || "";
    byId("profileEmail").value = profile.email || "";
    byId("profilePhone").value = profile.phone || "";
    byId("profileGithub").value = profile.socials && profile.socials.github || "";
    byId("profileLinkedin").value = profile.socials && profile.socials.linkedin || "";
    byId("profileX").value = profile.socials && profile.socials.x || "";
    byId("profileHero").value = profile.heroSummary || "";
    byId("profileAbout").value = profile.aboutSummary || "";
    byId("profileTagline").value = profile.aboutTagline || "";
    byId("profileContact").value = profile.contactMessage || "";
    byId("profileSkills").value = (data.skills || []).join(", ");
    byId("profileAchievements").value = (data.achievements || []).map((item) => [item.value, item.label, item.icon].join(" | ")).join("\n");
  }
  function renderList(container, items, kind) {
    container.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Nothing added yet.";
      container.append(empty);
      return;
    }
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "managed-item";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.title || "Untitled";
      const subtitle = document.createElement("p");
      subtitle.textContent = kind === "project" ? (item.technologies || []).join(", ") : [item.issuer, item.date].filter(Boolean).join(" · ");
      details.append(title, subtitle);
      const actions = document.createElement("div");
      actions.className = "item-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "button button-secondary";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => kind === "project" ? editProject(item.id) : editCertificate(item.id));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button button-danger";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => kind === "project" ? removeProject(item.id) : removeCertificate(item.id));
      actions.append(edit, remove);
      row.append(details, actions);
      container.append(row);
    });
  }
  function refreshLists() {
    renderList(byId("projectList"), data.projects || [], "project");
    renderList(byId("certificateList"), data.certificates || [], "certificate");
    renderResume();
    updatePending();
  }
  function clearProjectForm() {
    byId("projectForm").reset();
    byId("projectId").value = "";
    byId("projectVisual").value = "dashboard";
    byId("projectFormTitle").textContent = "New project";
    byId("projectForm").hidden = true;
  }
  function editProject(id) {
    const item = data.projects.find((entry) => entry.id === id);
    if (!item) return;
    byId("projectId").value = item.id;
    byId("projectTitle").value = item.title || "";
    byId("projectDescription").value = item.description || "";
    byId("projectTech").value = (item.technologies || []).join(", ");
    byId("projectVisual").value = item.visual || "dashboard";
    byId("projectDemo").value = item.demoUrl || "";
    byId("projectRepo").value = item.repoUrl || "";
    byId("projectImage").value = "";
    byId("projectFile").value = "";
    byId("projectFormTitle").textContent = "Edit project: " + item.title;
    byId("projectForm").hidden = false;
    byId("projectForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function saveProject(event) {
    event.preventDefault();
    try {
      const id = byId("projectId").value || ("project-" + Date.now());
      const previous = data.projects.find((entry) => entry.id === id);
      const next = {
        id,
        title: byId("projectTitle").value.trim(),
        description: byId("projectDescription").value.trim(),
        technologies: byId("projectTech").value.split(",").map((value) => value.trim()).filter(Boolean),
        visual: byId("projectVisual").value,
        demoUrl: byId("projectDemo").value.trim(),
        repoUrl: byId("projectRepo").value.trim(),
        imagePath: previous ? previous.imagePath || "" : "",
        filePath: previous ? previous.filePath || "" : ""
      };
      const oldPaths = previous ? [previous.imagePath, previous.filePath].filter(Boolean) : [];
      const imageFile = byId("projectImage").files[0];
      const projectFile = byId("projectFile").files[0];
      if (imageFile) next.imagePath = stageFile("portfolio-assets", imageFile);
      if (projectFile) next.filePath = stageFile("portfolio-assets", projectFile);
      if (previous) data.projects = data.projects.map((entry) => entry.id === id ? next : entry);
      else data.projects.push(next);
      oldPaths.filter((path) => path !== next.imagePath && path !== next.filePath).forEach(cleanupAsset);
      clearProjectForm();
      refreshLists();
      status(byId("publishStatus"), "Project staged. Publish to save it to GitHub.", false);
    } catch (error) { status(byId("publishStatus"), error.message, true); }
  }
  function removeProject(id) {
    const item = data.projects.find((entry) => entry.id === id);
    if (!item || !window.confirm("Remove this project? Unshared attached files will be deleted from the branch when published.")) return;
    data.projects = data.projects.filter((entry) => entry.id !== id);
    [item.imagePath, item.filePath].filter(Boolean).forEach(cleanupAsset);
    refreshLists();
    status(byId("publishStatus"), "Project removal staged for GitHub.", false);
  }
  function clearCertificateForm() {
    byId("certificateForm").reset();
    byId("certificateId").value = "";
    byId("certificateFormTitle").textContent = "New certificate";
    byId("certificateForm").hidden = true;
  }
  function editCertificate(id) {
    const item = data.certificates.find((entry) => entry.id === id);
    if (!item) return;
    byId("certificateId").value = item.id;
    byId("certificateTitle").value = item.title || "";
    byId("certificateIssuer").value = item.issuer || "";
    byId("certificateDate").value = item.date || "";
    byId("certificateNumber").value = item.certificateId || "";
    byId("certificateDescription").value = item.description || "";
    byId("certificateFile").value = "";
    byId("certificateFormTitle").textContent = "Edit certificate: " + item.title;
    byId("certificateForm").hidden = false;
    byId("certificateForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function saveCertificate(event) {
    event.preventDefault();
    try {
      const id = byId("certificateId").value || ("certificate-" + Date.now());
      const previous = data.certificates.find((entry) => entry.id === id);
      const next = {
        id,
        title: byId("certificateTitle").value.trim(),
        issuer: byId("certificateIssuer").value.trim(),
        date: byId("certificateDate").value.trim(),
        certificateId: byId("certificateNumber").value.trim(),
        description: byId("certificateDescription").value.trim(),
        assetPath: previous ? previous.assetPath || "" : "",
        filePath: previous ? previous.filePath || "" : ""
      };
      const oldPaths = previous ? [previous.assetPath, previous.filePath].filter(Boolean) : [];
      const file = byId("certificateFile").files[0];
      if (file) {
        next.assetPath = stageFile("certificates", file);
        next.filePath = next.assetPath;
      }
      if (previous) data.certificates = data.certificates.map((entry) => entry.id === id ? next : entry);
      else data.certificates.push(next);
      oldPaths.filter((path) => path !== next.assetPath && path !== next.filePath).forEach(cleanupAsset);
      clearCertificateForm();
      refreshLists();
      status(byId("publishStatus"), "Certificate staged. Publish to save it to GitHub.", false);
    } catch (error) { status(byId("publishStatus"), error.message, true); }
  }
  function removeCertificate(id) {
    const item = data.certificates.find((entry) => entry.id === id);
    if (!item || !window.confirm("Remove this certificate? Its unshared file will be deleted from the branch when published.")) return;
    data.certificates = data.certificates.filter((entry) => entry.id !== id);
    [item.assetPath, item.filePath].filter(Boolean).forEach(cleanupAsset);
    refreshLists();
    status(byId("publishStatus"), "Certificate removal staged for GitHub.", false);
  }
  function saveProfile() {
    const rows = byId("profileAchievements").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    data.profile = {
      role: byId("profileRole").value.trim(),
      email: byId("profileEmail").value.trim(),
      phone: byId("profilePhone").value.trim(),
      heroSummary: byId("profileHero").value.trim(),
      aboutSummary: byId("profileAbout").value.trim(),
      aboutTagline: byId("profileTagline").value.trim(),
      contactMessage: byId("profileContact").value.trim(),
      socials: { github: byId("profileGithub").value.trim(), linkedin: byId("profileLinkedin").value.trim(), x: byId("profileX").value.trim() }
    };
    data.skills = byId("profileSkills").value.split(",").map((value) => value.trim()).filter(Boolean);
    data.achievements = rows.map((line) => {
      const parts = line.split("|").map((part) => part.trim());
      return { value: parts[0] || "", label: parts[1] || "", icon: ["code", "chart", "users", "trophy"].includes(parts[2]) ? parts[2] : "code" };
    });
    updatePending();
    status(byId("publishStatus"), "Profile changes staged. Publish to save them to GitHub.", false);
  }
  async function connect(event) {
    event.preventDefault();
    token = byId("githubToken").value.trim();
    if (!token) return;
    status(byId("connectionStatus"), "Checking repository access…", false);
    try {
      await api("");
      const ref = await api("git/ref/heads/" + encodeURIComponent(config.branch));
      headSha = ref.object.sha;
      const filePath = config.contentPath.split("/").map(encodeURIComponent).join("/");
      const file = await api("contents/" + filePath + "?ref=" + encodeURIComponent(config.branch));
      if (!file.content) throw new Error("The portfolio data file was not found on this branch.");
      data = JSON.parse(decodeBase64(file.content));
      if (!Array.isArray(data.projects) || !Array.isArray(data.certificates)) throw new Error("The portfolio data file has an unexpected format.");
      persistedData = clone(data);
      byId("githubToken").value = "";
      byId("adminWorkspace").hidden = false;
      byId("connectedRepository").textContent = config.owner + "/" + config.repository + " · " + config.branch;
      status(byId("connectionStatus"), "Connected. Changes remain staged until you publish.", false);
      fillProfile();
      refreshLists();
    } catch (error) {
      token = "";
      headSha = "";
      byId("adminWorkspace").hidden = true;
      status(byId("connectionStatus"), error.message + " Check the token, repository selection, and branch.", true);
    }
  }
  async function publish() {
    if (!token || !data || !headSha) return;
    const changedContent = JSON.stringify(data) !== JSON.stringify(persistedData);
    const deletes = Array.from(pendingDeletes).filter(safeManagedPath);
    const uploads = Array.from(stagedAssets.entries());
    if (!changedContent && !deletes.length && !uploads.length) return;
    const summary = "Publish to " + config.owner + "/" + config.repository + " (" + config.branch + ")?\n\nContent file: " + (changedContent ? "updated" : "unchanged") + "\nFile uploads: " + uploads.length + "\nFiles deleted from the current branch: " + deletes.length;
    if (!window.confirm(summary)) return;
    byId("publishButton").disabled = true;
    status(byId("publishStatus"), "Creating one GitHub commit…", false);
    try {
      const latest = await api("git/ref/heads/" + encodeURIComponent(config.branch));
      if (latest.object.sha !== headSha) throw new Error("The branch changed since you connected. Sign out and reconnect before publishing to avoid overwriting newer work.");
      const parent = await api("git/commits/" + encodeURIComponent(headSha));
      const entries = [];
      for (const pair of uploads) {
        const blob = await api("git/blobs", { method: "POST", body: JSON.stringify({ content: encodeBase64(new Uint8Array(await pair[1].arrayBuffer())), encoding: "base64" }) });
        entries.push({ path: pair[0], mode: "100644", type: "blob", sha: blob.sha });
      }
      if (changedContent) {
        const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2) + "\n");
        const blob = await api("git/blobs", { method: "POST", body: JSON.stringify({ content: encodeBase64(bytes), encoding: "base64" }) });
        entries.push({ path: config.contentPath, mode: "100644", type: "blob", sha: blob.sha });
      }
      deletes.forEach((path) => {
        if (!uploads.some((pair) => pair[0] === path)) entries.push({ path, mode: "100644", type: "blob", sha: null });
      });
      const tree = await api("git/trees", { method: "POST", body: JSON.stringify({ base_tree: parent.tree.sha, tree: entries }) });
      const commit = await api("git/commits", { method: "POST", body: JSON.stringify({ message: "Update portfolio content from admin panel", tree: tree.sha, parents: [headSha] }) });
      await api("git/refs/heads/" + encodeURIComponent(config.branch), { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
      headSha = commit.sha;
      persistedData = clone(data);
      stagedAssets.clear();
      pendingDeletes.clear();
      status(byId("publishStatus"), "Published commit " + commit.sha.slice(0, 7) + ". GitHub Pages will update if enabled for this branch.", false);
    } catch (error) {
      status(byId("publishStatus"), error.message, true);
    } finally {
      byId("publishButton").disabled = false;
      updatePending();
    }
  }
  function signOut() {
    if (data && (pendingDeletes.size || stagedAssets.size || JSON.stringify(data) !== JSON.stringify(persistedData))) {
      if (!window.confirm("Discard unpublished changes and sign out?")) return;
    }
    token = "";
    data = null;
    persistedData = null;
    headSha = "";
    stagedAssets.clear();
    pendingDeletes.clear();
    byId("adminWorkspace").hidden = true;
    byId("githubToken").value = "";
    status(byId("connectionStatus"), "Signed out. The token is no longer held by this page.", false);
  }

  byId("connectForm").addEventListener("submit", connect);
  byId("profileForm").addEventListener("submit", (event) => { event.preventDefault(); saveProfile(); });
  byId("resumeFile").addEventListener("change", (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!/\.pdf$/i.test(file.name)) { status(byId("publishStatus"), "Choose a PDF resume.", true); event.target.value = ""; return; }
    try {
      const oldPath = data.resume && data.resume.path;
      data.resume = { path: stageFile("portfolio-assets", file) };
      cleanupAsset(oldPath);
      renderResume();
      updatePending();
      status(byId("publishStatus"), "Resume staged. Publish to replace it on GitHub.", false);
    } catch (error) { status(byId("publishStatus"), error.message, true); }
  });
  byId("removeResume").addEventListener("click", () => {
    if (!data || !data.resume || !data.resume.path) return;
    if (!window.confirm("Remove the resume from the site and delete it from the branch when published?")) return;
    const oldPath = data.resume.path;
    data.resume = { path: "" };
    cleanupAsset(oldPath);
    renderResume();
    updatePending();
    status(byId("publishStatus"), "Resume removal staged for GitHub.", false);
  });
  byId("newProject").addEventListener("click", () => { clearProjectForm(); byId("projectForm").hidden = false; byId("projectForm").scrollIntoView({ behavior: "smooth", block: "center" }); });
  byId("projectForm").addEventListener("submit", saveProject);
  byId("cancelProject").addEventListener("click", clearProjectForm);
  byId("newCertificate").addEventListener("click", () => { clearCertificateForm(); byId("certificateForm").hidden = false; byId("certificateForm").scrollIntoView({ behavior: "smooth", block: "center" }); });
  byId("certificateForm").addEventListener("submit", saveCertificate);
  byId("cancelCertificate").addEventListener("click", clearCertificateForm);
  byId("publishButton").addEventListener("click", publish);
  byId("logoutButton").addEventListener("click", signOut);
})();