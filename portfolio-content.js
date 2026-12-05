(() => {
  const byId = (id) => document.getElementById(id);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const assetUrl = (path) => {
    if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\") || path.split("/").includes("..") || /^[a-z]+:/i.test(path)) return "";
    return path.split("/").map(encodeURIComponent).join("/");
  };
  const webUrl = (value) => {
    if (typeof value !== "string" || !value) return "";
    if (value.startsWith("#")) return value;
    try {
      const url = new URL(value, window.location.href);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (_) {}
    return "";
  };
  const setText = (selector, value) => {
    if (typeof value !== "string") return;
    document.querySelectorAll(selector).forEach((node) => { node.textContent = value; });
  };

  function renderSkills(items) {
    const grid = byId("skillGrid");
    if (!grid || !Array.isArray(items)) return;
    const colors = ["#ff6330", "#238aff", "#ffd43b", "#27d9ff", "#9d5cff", "#5fcf55", "#3da2e8", "#6ba9ff"];
    grid.replaceChildren(...items.filter((item) => typeof item === "string" && item.trim()).map((item, index) => {
      const skill = make("div", "skill", item.trim());
      skill.dataset.icon = item.trim().slice(0, 3).toUpperCase();
      skill.style.setProperty("--skill-color", colors[index % colors.length]);
      return skill;
    }));
  }

  function renderAchievements(items) {
    const grid = byId("achievementGrid");
    if (!grid || !Array.isArray(items)) return;
    const icons = { code: "</>", chart: "UP", users: "++", trophy: "1st" };
    grid.replaceChildren(...items.map((item) => {
      const icon = Object.prototype.hasOwnProperty.call(icons, item.icon) ? item.icon : "code";
      const stat = make("div", "stat");
      stat.append(make("span", "stat-icon " + icon, icons[icon]));
      stat.append(make("strong", "", String(item.value || "")), make("small", "", String(item.label || "")));
      return stat;
    }));
  }

  function drawCluster(canvas) {
    const context = canvas.getContext("2d");
    if (!context) return;
    const groups = [{ x: 130, y: 100, color: "#25bbff" }, { x: 215, y: 70, color: "#89e942" }, { x: 275, y: 128, color: "#ff8c2f" }];
    groups.forEach((group) => {
      for (let index = 0; index < 28; index += 1) {
        context.beginPath();
        context.arc(group.x + (Math.random() - 0.5) * 90, group.y + (Math.random() - 0.5) * 70, 2 + Math.random() * 2, 0, Math.PI * 2);
        context.fillStyle = group.color;
        context.fill();
      }
    });
  }

  function attachPreview(visual, source, alt, loadingMessage) {
    const img = make("img");
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.fetchPriority = "low";
    const hint = make("span", "preview-hint", loadingMessage);
    img.addEventListener("load", () => hint.remove(), { once: true });
    img.addEventListener("error", () => { img.remove(); hint.textContent = "Preview unavailable"; }, { once: true });
    visual.append(hint, img);
    img.src = source;
  }
  function projectVisual(project) {
    const image = assetUrl(project.imagePath);
    if (image) {
      const visual = make("div", "project-visual certificate-preview");
      attachPreview(visual, image, project.title + " project preview", "Loading project preview…");
      return visual;
    }
    if (project.visual === "career") {
      const visual = make("div", "project-visual ai-preview");
      const label = make("div");
      label.append(make("strong", "", "AI Career"), make("small", "", "Consultant"));
      visual.append(label, make("span"), make("span"), make("span"));
      return visual;
    }
    if (project.visual === "clusters") {
      const visual = make("div", "project-visual cluster-preview");
      const canvas = make("canvas");
      canvas.width = 420;
      canvas.height = 210;
      visual.append(canvas);
      drawCluster(canvas);
      return visual;
    }
    const visual = make("div", "project-visual dashboard-preview");
    for (let index = 0; index < 4; index += 1) visual.append(make("span"));
    return visual;
  }

  function action(container, label, href, options) {
    const link = make("a", "", label);
    link.href = href;
    if (options && options.download) link.download = "";
    if (options && options.external) {
      link.target = "_blank";
      link.rel = "noreferrer";
    }
    container.append(link);
  }

  function renderProjects(items) {
    const grid = byId("projectGrid");
    if (!grid || !Array.isArray(items)) return;
    const cards = items.map((project) => {
      const card = make("article", "project-card glass-card");
      card.append(projectVisual(project));
      const tags = make("div", "tag-row");
      (Array.isArray(project.technologies) ? project.technologies : []).forEach((tag) => tags.append(make("span", "", tag)));
      card.append(tags, make("h3", "", project.title || "Untitled project"), make("p", "", project.description || ""));
      const actions = make("div", "project-actions");
      const demo = webUrl(project.demoUrl);
      const repo = webUrl(project.repoUrl);
      const file = assetUrl(project.filePath);
      if (demo) action(actions, "Live Demo ↗", demo, { external: /^https?:/i.test(demo) });
      if (file) action(actions, "Project File ↓", file, { download: true });
      if (repo) action(actions, "GitHub GH ↗", repo, { external: true });
      if (actions.childElementCount) card.append(actions);
      return card;
    });
    grid.replaceChildren(...cards);
  }

  function renderCertificates(items) {
    const grid = byId("certificateGrid");
    if (!grid || !Array.isArray(items)) return;
    const cards = items.map((certificate) => {
      const card = make("article", "project-card glass-card");
      const visual = make("div", "project-visual certificate-preview");
      const preview = assetUrl(certificate.assetPath) || assetUrl(certificate.filePath);
      if (preview && /\.pdf$/i.test(preview)) {
        visual.classList.add("pdf-preview");
        visual.setAttribute("aria-hidden", "true");
        visual.append(make("span", "pdf-file-icon", "PDF"), make("span", "", "Certificate PDF"));
      } else if (preview) {
        attachPreview(visual, preview, certificate.title + " certificate", "Loading certificate…");
      } else {
        visual.classList.add("pdf-preview");
        visual.append(make("span", "", "Certificate file"));
      }
      card.append(visual);
      const tags = make("div", "tag-row");
      if (certificate.issuer) tags.append(make("span", "", certificate.issuer));
      if (certificate.date) tags.append(make("span", "", certificate.date));
      card.append(tags, make("h3", "", certificate.title || "Certificate"), make("p", "", certificate.description || ""));
      if (certificate.certificateId) card.append(make("p", "", "Certificate ID: " + certificate.certificateId));
      const actions = make("div", "project-actions");
      const viewFile = assetUrl(certificate.filePath) || preview;
      if (viewFile) action(actions, "View Certificate ↗", viewFile, { external: true });
      const file = assetUrl(certificate.filePath);
      if (file) action(actions, "Download File ↓", file, { download: true });
      if (actions.childElementCount) card.append(actions);
      return card;
    });
    grid.replaceChildren(...cards);
  }

  function renderProfile(data) {
    const profile = data.profile || {};
    setText('[data-portfolio="role"]', profile.role || "");
    setText("#heroSummary", profile.heroSummary || "");
    setText("#aboutSummary", profile.aboutSummary || "");
    setText("#aboutTagline", profile.aboutTagline || "");
    setText("#contactMessage", profile.contactMessage || "");
    const email = byId("contactEmail");
    if (email && profile.email) {
      email.href = "mailto:" + profile.email;
      email.textContent = "Email: " + profile.email;
    }
    const phone = byId("contactPhone");
    if (phone && profile.phone) {
      phone.href = "tel:" + profile.phone.replace(/[^\d+]/g, "");
      phone.textContent = "Call: " + profile.phone;
    }
    const socials = profile.socials || {};
    ["GitHub", "LinkedIn", "X"].forEach((label) => {
      const key = label === "GitHub" ? "github" : label === "LinkedIn" ? "linkedin" : "x";
      document.querySelectorAll('a[aria-label="' + label + '"]').forEach((link) => {
        const href = webUrl(socials[key]);
        if (href) link.href = href;
        else link.hidden = true;
      });
    });
  }

  async function loadPortfolioData() {
    try {
      const response = await fetch("portfolio-data.json");
      if (!response.ok) return;
      const data = await response.json();
      renderProfile(data);
      renderSkills(data.skills);
      renderAchievements(data.achievements);
      renderProjects(data.projects);
      renderCertificates(data.certificates);
      const resume = byId("resumeDownload");
      const path = assetUrl(data.resume && data.resume.path);
      if (resume && path) resume.href = path;
      else if (resume) resume.hidden = true;
    } catch (_) {
      // Retain the original HTML content when the JSON file is unavailable.
    }
  }
  loadPortfolioData();
})();