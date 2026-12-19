// Shared by the homepage and publication explorer. All data is local.
window.initResearch = function ({ papers, lang, resolveAssetUrl, slugifyPublication, createResourceLink }) {
  const t = (zh, en) => lang === "zh" ? zh : en;
  const topics = {
    audio: t("音频反诈", "Audio"),
    web: t("短信与网页", "SMS & web"),
    video: t("视频反诈", "Video"),
    agents: t("智能体与大模型", "Agents & LLMs")
  };
  const views = { list: t("列表", "List"), cards: t("卡片", "Cards"), map: t("图谱", "Map") };
  const keywords = {
    audio: "音频 语音 反诈 audio speech",
    web: "短信 消息 网页 sms web",
    video: "视频 反诈 video",
    agents: "智能体 大模型 agents llm"
  };
  const summary = (p) => lang === "zh" && p.summaryZh ? p.summaryZh : p.summary;
  const slug = slugifyPublication;
  const bySlug = new Map(papers.map(p => [slug(p), p]));
  const icons = {
    list: "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12",
    cards: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    map: "M5 14a3 3 0 1 0 0 6 3 3 0 1 0 0-6M12 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6M19 14a3 3 0 1 0 0 6 3 3 0 1 0 0-6M7 14l4-5m2 0 4 5M8 17h8",
    search: "M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M16 16l5 5",
    copy: "M8 8h12v13H8zM4 16V3h11",
    expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
    close: "M5 5l14 14M5 19 19 5",
    wave: "M1 12h3m3-5v10m5-15v20m5-15v10m3-5h3"
  };
  const icon = (name) => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
      <path d="${icons[name]}" /></svg>`;

  function resources(p) {
    return `<div class="resource-list">
      ${createResourceLink("GitHub", p.links.github || p.links.code, "github")}
      ${createResourceLink("arXiv", p.links.arxiv, "arxiv")}
      ${createResourceLink("Model", p.links.hfModel, "hf-model")}
      ${createResourceLink("Dataset", p.links.hfDataset, "hf-dataset")}
      ${p.citation ? `<button type="button" class="resource-link cite" data-copy="${slug(p)}"
          title="${t("复制 arXiv 版 BibTeX", "Copy arXiv BibTeX")}">${icon("copy")} BibTeX</button>` : ""}
    </div>`;
  }

  function figure(p) {
    return `<button class="publication-thumb" type="button" data-image="${slug(p)}"
        aria-label="${t("放大插图", "Enlarge figure")} · ${p.shortTitle}">
        <img src="${resolveAssetUrl(p.image)}" alt="${p.imageAlt || p.title}" loading="lazy" decoding="async">
        <span>${icon("expand")}</span>
      </button>`;
  }

  function metadata(p, compact = false) {
    return `<div class="publication-meta">
      <div class="meta-badges"><span class="meta-badge">${p.venue}</span>
        <span class="topic-name" data-topic="${p.topic}">${topics[p.topic] || ""}</span>
      </div>
      <h3><button type="button" class="paper-title" data-paper="${slug(p)}">${p.shortTitle}</button></h3>
      ${compact ? "" : `<p class="publication-title-line">${p.title}</p>`}
      <p>${summary(p)}</p>
    </div>`;
  }

  function paperCard(p, mode) {
    const row = mode === "list";
    return `<article class="${row ? "publication-row" : "publication-card"}"
        ${mode === "featured" ? "" : `id="${slug(p)}"`}>
      ${mode === "featured" ? "" : figure(p)}
      ${metadata(p, mode === "featured")}
      ${resources(p)}
    </article>`;
  }

  // Use a separate native dialog for figures so Escape restores the paper view.
  function openDialog(title, body, kind) {
    const dialog = document.createElement("dialog");
    dialog.className = "research-dialog " + kind;
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `
      <div class="dialog-bar"><strong>${title}</strong>
        <button type="button" class="dialog-close" aria-label="${t("关闭", "Close")}" autofocus>${icon("close")}</button>
      </div>${body}`;
    dialog.querySelector(".dialog-close").onclick = () => dialog.close();
    dialog.addEventListener("click", (e) => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  function showPaper(p) {
    openDialog(p.shortTitle, `<div class="paper-detail">
      ${figure(p)}
      <div class="detail-text">
        <span class="meta-badge">${p.venue}</span>
        <h3>${p.title}</h3>
        <p>${summary(p)}</p>
        ${resources(p)}
      </div>
    </div>`, "paper-dialog");
  }

  function showImage(p) {
    const src = resolveAssetUrl(p.image);
    const dialog = openDialog(p.shortTitle, `
      <div class="zoom-area"><button type="button" aria-pressed="false" aria-label="${t("切换缩放","Toggle zoom")}">
        <img src="${src}" alt="${p.imageAlt || p.title}">
      </button></div>
      <a class="text-link" target="_blank" rel="noreferrer" href="${src}">${t("查看原图", "Open original")} ↗</a>
    `, "figure-dialog");
    const zoom = dialog.querySelector(".zoom-area button");
    zoom.onclick = () => zoom.setAttribute("aria-pressed", String(zoom.getAttribute("aria-pressed") === "false"));
  }

  async function copyBib(p, button) {
    if (button.getAttribute("aria-disabled") === "true") return;
    const { key, authors, primaryClass, doi } = p.citation;
    const bib = `@misc{${key},
  title = {{${p.title}}},
  author = {${authors}},
  year = {${p.year}},
  eprint = {${p.links.arxiv.split("/").pop()}},
  archivePrefix = {arXiv},
  primaryClass = {${primaryClass}},${doi ? `\n  doi = {${doi}},` : ""}
  url = {${p.links.arxiv}}
}`;
    try {
      await navigator.clipboard.writeText(bib);
      button.textContent = t("已复制", "Copied");
      button.setAttribute("aria-disabled", "true");
      setTimeout(() => {
        button.innerHTML = icon("copy") + " BibTeX";
        button.removeAttribute("aria-disabled");
      }, 1800);
    } catch {
      const dialog = openDialog(t("手动复制 BibTeX", "Copy BibTeX manually"),
        '<textarea aria-label="BibTeX" rows="12" readonly></textarea>', "bib-dialog");
      const textarea = dialog.querySelector("textarea");
      textarea.value = bib;
      textarea.select();
    }
  }

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-paper], [data-image], [data-copy]");
    if (!trigger) return;
    const { paper, image, copy } = trigger.dataset;
    if (copy) copyBib(bySlug.get(copy), trigger);
    if (image) showImage(bySlug.get(image));
    if (paper) showPaper(bySlug.get(paper));
  });

  // Draw through the actual label positions, including wrapped labels on narrow screens.
  function wireMap(plot) {
    const rect = plot.getBoundingClientRect();
    const root = plot.querySelector(".map-root");
    const stellar = plot.classList.contains("constellation") && getComputedStyle(root).position === "absolute";
    const center = (element, edge) => {
      const box = element.getBoundingClientRect();
      if (stellar) {
        return [box.left + box.width / 2 - rect.left,
          box.top + (element === root ? box.height / 2 : 8) - rect.top];
      }
      return [box[edge] - rect.left, box.top - rect.top + box.height / 2];
    };
    function path([x, y], [endX, endY], key = "") {
      const mid = (x + endX) / 2;
      const line = stellar ? "L" : `C${mid} ${y} ${mid} ${endY} `;
      return `<path data-path="${key}" pathLength="100" d="M${x} ${y} ${line}${endX} ${endY}"/>`;
    }
    const wires = plot.querySelector(".map-wires");
    const paths = [...plot.querySelectorAll(".branch")].map(group => {
      const topic = group.querySelector(".branch-label");
      const trunk = root.offsetWidth ? path(center(root, "right"), center(topic, "left")) : "";
      const leaves = [...group.querySelectorAll(".leaf")].map(button =>
        path(center(topic, "right"), center(button, "left"), button.dataset.paper));
      return `<g data-topic="${group.dataset.topic}">${trunk}${leaves.join("")}</g>`;
    }).join("");
    if (stellar) {
      const cutouts = [...plot.querySelectorAll(".branch-label, .leaf")].map(node => {
        const box = node.getBoundingClientRect();
        return `<rect x="${box.left - rect.left - 3}" y="${box.top - rect.top + 20}"
          width="${box.width + 6}" height="${box.height - 23}" fill="black" />`;
      });
      wires.innerHTML = `<defs><mask id="star-labels" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <rect width="100%" height="100%" fill="white"/>${cutouts.join("")}
      </mask></defs><g mask="url(#star-labels)">${paths}</g>`;
    } else {
      wires.innerHTML = paths;
    }
    highlight(plot);
  }

  function highlight(plot) {
    const active = plot.querySelector(".leaf.current");
    plot.querySelectorAll("[data-path]").forEach(line => {
      const match = line.dataset.path ? line.dataset.path === active.dataset.paper
        : line.parentNode.dataset.topic === active.closest(".branch").dataset.topic;
      line.classList.toggle("lit", match);
    });
  }

  const observer = new ResizeObserver(entries => {
    for (const { target } of entries) if (target.isConnected) wireMap(target);
  });

  // Keep a stable star position for each paper. If the collection grows past
  // this layout, use the flexible branch diagram until new positions are added.
  function arrangeStars(plot) {
    const coordinates = {
      audio: [[23, 20], [9, 4], [35, 2], [10, 35], [46, 25]],
      web: [[70, 24], [59, 4], [86, 10]],
      video: [[77, 52], [82, 73]],
      agents: [[31, 73], [17, 56], [11, 86], [41, 92], [55, 69]]
    };
    for (const branch of plot.querySelectorAll(".branch")) {
      const positions = coordinates[branch.dataset.topic];
      const nodes = branch.querySelectorAll(".branch-label,.leaf");
      if (!positions || nodes.length > positions.length) return;
      nodes.forEach((node, index) => {
        const [x, y] = positions[index];
        node.style.setProperty("--x", x + "%");
        node.style.setProperty("--y", y + "%");
      });
    }
    plot.classList.add("constellation");
  }

  function starField(container) {
    const sky = document.createElement("canvas");
    sky.className = "star-field";
    sky.setAttribute("aria-hidden", "true");
    sky.width = 1800;
    sky.height = 1050;
    container.prepend(sky);
    const context = sky.getContext("2d");
    if (!context) return;
    let seed = 712;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 6700; i++) {
      const x = random() * sky.width;
      const band = (random() + random() + random() - 1.5) * 220;
      const y = i < 3200 ? random() * sky.height : 910 - x * .45 + band + 60 * Math.cos(x / 240);
      const r = i % 79 === 0 ? 1.65 : random() * .88;
      context.fillStyle = i % 7 === 0 ? "#bb8755" : i % 3 ? "#467b91" : "#ffffff";
      context.globalAlpha = random() * .65;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
      // A few brighter points keep the sky visible against the pale paper.
      if (i % 157 === 0) {
        context.fillStyle = "#ffffff";
        context.globalAlpha = .95;
        context.beginPath();
        context.moveTo(x, y - 7);
        context.lineTo(x + 1.3, y - 1.3);
        context.lineTo(x + 6, y);
        context.lineTo(x + 1.3, y + 1.3);
        context.lineTo(x, y + 7);
        context.lineTo(x - 1.3, y + 1.3);
        context.lineTo(x - 6, y);
        context.lineTo(x - 1.3, y - 1.3);
        context.fill();
      }
    }
  }

  function drawMap(container, items) {
    observer.disconnect();
    const groups = new Map(Object.keys(topics).map(key => [key, []]));
    items.forEach(p => {
      const key = topics[p.topic] ? p.topic : "other";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });
    container.innerHTML = `<div class="research-map">
      <div class="map-plot">
        <svg class="map-wires" aria-hidden="true"></svg>
        <div class="map-root" aria-hidden="true">${icon("wave")}</div>
        <div class="branches">
          ${[...groups].filter(([, entries]) => entries.length).map(([key, entries]) => `
            <div class="branch" data-topic="${key}">
              <strong class="branch-label">${topics[key] || t("其他", "Other")}</strong>
              <div class="leaves">
                ${entries.map(p => `<button type="button" class="leaf" data-paper="${slug(p)}"
                  aria-haspopup="dialog">${p.shortTitle}</button>`).join("")}
              </div>
            </div>`).join("")}
        </div>
      </div>
      <aside class="map-preview"></aside>
    </div>`;
    const plot = container.querySelector(".map-plot");
    const panel = container.querySelector(".map-preview");
    if (container.id === "home-map") {
      starField(container.closest(".map-section"));
      arrangeStars(plot);
      const reveal = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        plot.classList.add("charted");
        reveal.disconnect();
      }, {threshold: .18});
      reveal.observe(plot);
    }
    function preview(button) {
      if (button.classList.contains("current")) return;
      const p = bySlug.get(button.dataset.paper);
      plot.querySelector(".current")?.classList.remove("current");
      button.classList.add("current");
      panel.innerHTML = `${figure(p)}${metadata(p, true)}${resources(p)}`;
      if (container.id === "home-map") {
        panel.querySelector(".publication-meta").insertAdjacentHTML("beforeend",
          `<button type="button" class="see-paper" data-paper="${slug(p)}">${t("查看论文详情","Paper details")} ↗</button>`);
      }
      highlight(plot);
    }
    plot.querySelectorAll(".leaf").forEach(button => {
      button.onpointerenter = event => {
        if (event.pointerType === "mouse") preview(button);
      };
      button.onfocus = () => preview(button);
    });
    preview(plot.querySelector('[data-paper="teleantifraud-2-0"]') || plot.querySelector(".leaf"));
    observer.observe(plot);
    document.fonts.ready.then(() => {
      if (plot.isConnected) wireMap(plot);
    });
  }

  const explorer = document.getElementById("publication-table");
  function setupExplorer() {
    const tools = document.getElementById("paper-tools");
    const years = [...new Set(papers.map(p => p.year))].sort().reverse();
    function select(name, label, entries) {
      return `<select name="${name}" aria-label="${label}">${entries.map(([value, text]) =>
        `<option value="${value}">${text}</option>`).join("")}</select>`;
    }
    tools.innerHTML = `<form class="paper-form" role="search">
      <div class="search-line">
        <label class="search-box">${icon("search")}
          <input name="q" type="search" autocomplete="off" aria-label="${t("搜索论文", "Search papers")}"
            placeholder="${t("搜索标题、作者、会议或关键词", "Search by title, author, venue or keyword")}">
        </label>
        <div class="view-switch" role="group" aria-label="${t("浏览方式", "View")}">
          ${Object.entries(views).map(([key, label]) =>
            `<button type="button" data-view="${key}">${icon(key)}${label}</button>`).join("")}
        </div>
      </div>
      <div class="topic-filters" role="group" aria-label="${t("研究方向", "Research area")}">
        ${[["", t("全部", "All")], ...Object.entries(topics)].map(([key, title]) =>
          `<button type="button" data-filter="${key}">${title}</button>`).join("")}
      </div>
      <div class="filter-line">
        ${select("year", t("年份", "Year"), [["", t("全部年份","All years")], ...years.map(y => [y,y])])}
        ${select("status", t("录用状态","Status"), [["", t("全部状态","All statuses")],
          ["Accepted", t("已录用","Accepted")], ["Preprint",t("预印本","Preprint")]])}
        ${select("resource", t("资源","Resource"), [["",t("全部资源","All resources")],
          ["code", t("附代码链接","Code link")], ["hfDataset",t("有数据集","Dataset")], ["hfModel",t("有模型","Model")]])}
        ${select("sort", t("排序","Sort by"), [["",t("最新优先","Newest first")], ["oldest",t("最早优先","Oldest first")],
          ["venue",t("按会议排序","Venue A–Z")]])}
        <button type="reset" class="clear-filters">${t("重置", "Reset")}</button>
        <output aria-live="polite"></output>
      </div>
    </form>`;

    const form = tools.querySelector("form");
    const params = new URLSearchParams(location.search);
    let view = Object.hasOwn(views, params.get("view")) ? params.get("view") : "list";
    let topic = Object.hasOwn(topics, params.get("topic")) ? params.get("topic") : "";
    for (const field of form.querySelectorAll("input, select")) {
      const value = params.get(field.name);
      if (value && (!field.options || [...field.options].some(o => o.value === value))) field.value = value;
    }

    function redraw() {
      const {q, year, status, resource, sort} = Object.fromEntries(new FormData(form));
      const terms = q.trim().toLowerCase().split(/\s+/);
      const results = papers.filter(p => {
        if ((topic && topic !== p.topic) || (year && p.year !== year) || (status && p.status !== status)) return false;
        if (resource === "code" ? !(p.links.github || p.links.code) : resource && !p.links[resource]) return false;
        const haystack = [p.title, p.shortTitle, p.summary, p.summaryZh, p.citation?.authors,
          p.venue, p.links.arxiv, topics[p.topic], keywords[p.topic]].join(" ").toLowerCase();
        return terms.every(term => haystack.includes(term));
      });
      if (sort === "oldest") results.reverse();
      if (sort === "venue") results.sort((a,b) => a.venue.localeCompare(b.venue));
      form.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
      form.querySelectorAll("[data-filter]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.filter === topic)));
      form.querySelector("output").value = t(`共 ${results.length} 篇`, `${results.length} ${results.length === 1 ? "paper" : "papers"}`);
      observer.disconnect();
      explorer.dataset.view = view;
      if (!results.length) {
        explorer.innerHTML = `<div class="empty-state"><h3>${t("没有匹配的论文", "No matching papers")}</h3>
          <button type="button" class="clear-filters">${t("清除筛选条件", "Clear filters")}</button></div>`;
        explorer.querySelector("button").onclick = () => form.reset();
      } else if (view === "map") {
        drawMap(explorer, results);
      } else {
        explorer.innerHTML = results.map(p => paperCard(p, view)).join("");
      }
      const url = new URL(location.href);
      const filters = {q, year, status, resource, sort, topic, view: view === "list" ? "" : view};
      for (const [name,value] of Object.entries(filters)) {
        if (value) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      }
      if (url.hash && bySlug.has(url.hash.slice(1)) && !document.getElementById(url.hash.slice(1))) url.hash = "";
      if (url.href !== location.href) history.replaceState(null, "", url);
      document.querySelectorAll("[data-lang-link]").forEach(link => {
        const target = new URL(link.href);
        target.search = url.search;
        target.hash = url.hash;
        link.href = target.href;
      });
    }
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("input", redraw);
    form.addEventListener("reset", () => {
      topic = "";
      queueMicrotask(redraw);
    });
    form.querySelectorAll("[data-view]").forEach(b => b.onclick = () => {
      view = b.dataset.view;
      redraw();
    });
    form.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => {
      topic = b.dataset.filter;
      redraw();
    });
    redraw();
  }

  if (explorer) setupExplorer();
  const home = document.getElementById("home-map");
  if (home && papers.length) {
    drawMap(home, papers);
    document.getElementById("publication-preview").innerHTML =
      papers.filter(p => p.featured).map(p => paperCard(p, "featured")).join("");
  }
};
