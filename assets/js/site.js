(function () {
  const siteData = window.TAF_SITE || { publications: [], members: [], partners: [] };
  const comparePublications = (a, b) => {
    const left = a.sortDate || a.year || "";
    const right = b.sortDate || b.year || "";
    return String(right).localeCompare(String(left));
  };
  const publicationsSorted = [...siteData.publications].sort(comparePublications);
  const lang = document.body.dataset.lang || "en";
  const assetPrefix = document.body.dataset.assetPrefix || "";
  const i18n = {
    en: {
      paper: "Paper",
      showAllMembers: (count) => `Show All Members (${count})`,
      collapseMembers: "Collapse Members",
      schools: "Featured universities",
      companies: "Companies"
    },
    zh: {
      paper: "论文",
      showAllMembers: (count) => `展开全部成员（${count}）`,
      collapseMembers: "收起成员",
      schools: "部分合作高校",
      companies: "合作企业"
    }
  };

  const partnerNameZh = {
    ppsuc: "中国人民公安大学",
    neu: "东北大学",
    buaa: "北京航空航天大学",
    pku: "北京大学",
    tsinghua: "清华大学",
    bupt: "北京邮电大学",
    huashunxinan: "华顺信安",
    scut: "华南理工大学",
    dlut: "大连理工大学"
  };

  const partnerGroups = [
    { key: "school", title: t("schools") }
  ].map((group) => ({
    ...group,
    partners: siteData.partners.filter((partner) => (partner.category || "school") === group.key)
  }));

  function t(key, ...args) {
    const table = i18n[lang] || i18n.en;
    const value = table[key];
    return typeof value === "function" ? value(...args) : value;
  }

  function resolveAssetUrl(url) {
    if (!url) {
      return "";
    }

    if (/^(https?:)?\/\//.test(url) || url.startsWith("/") || url.startsWith("../")) {
      return url;
    }

    return `${assetPrefix}${url}`;
  }

  function normalizePath(value) {
    if (!value) {
      return "/";
    }

    return value
      .replace(/\/index\.html$/, "/")
      .replace(/index\.html$/, "/")
      .replace(/\/+$/, "/");
  }

  function syncHeaderState() {
    const currentPath = normalizePath(window.location.pathname);
    const nav = document.querySelector(".site-nav");
    let activeNavLink = null;

    document.querySelectorAll(".site-nav a").forEach((link) => {
      const linkPath = normalizePath(new URL(link.getAttribute("href"), window.location.href).pathname);
      if (linkPath === currentPath) {
        link.setAttribute("aria-current", "page");
        activeNavLink = link;
      } else {
        link.removeAttribute("aria-current");
      }
    });

    if (nav && activeNavLink) {
      nav.style.setProperty("--nav-pill-width", `${activeNavLink.offsetWidth}px`);
      nav.style.setProperty("--nav-pill-x", `${activeNavLink.offsetLeft}px`);
      nav.style.setProperty("--nav-pill-opacity", "1");
      window.requestAnimationFrame(() => {
        nav.classList.add("is-ready");
      });
    }

    document.querySelectorAll(".lang-switch a").forEach((link) => {
      if (link.dataset.langLink === lang) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function enhanceLanguageSwitch() {
    const switcher = document.querySelector(".lang-switch");
    const links = Array.from(document.querySelectorAll(".lang-switch a"));
    if (!switcher || !links.length) {
      return;
    }

    window.requestAnimationFrame(() => {
      switcher.classList.add("is-ready");
    });

    links.forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (link.dataset.langLink === document.body.dataset.lang) {
          return;
        }

        event.preventDefault();
        const nextLang = link.dataset.langLink || lang;
        document.body.dataset.lang = nextLang;

        links.forEach((item) => {
          if (item === link) {
            item.setAttribute("aria-current", "page");
          } else {
            item.removeAttribute("aria-current");
          }
        });

        const target = new URL(link.href);
        target.hash = window.location.hash;
        window.setTimeout(() => {
          window.location.href = target.href;
        }, 220);
      });
    });
  }

  function enhanceSiteNav() {
    const nav = document.querySelector(".site-nav");
    const links = Array.from(document.querySelectorAll(".site-nav a"));
    const brand = document.querySelector(".brand");
    if (!nav || !links.length) {
      return;
    }

    function animateNavTo(link, href) {
      links.forEach((item) => {
        if (item === link) {
          item.setAttribute("aria-current", "page");
        } else {
          item.removeAttribute("aria-current");
        }
      });

      nav.style.setProperty("--nav-pill-width", `${link.offsetWidth}px`);
      nav.style.setProperty("--nav-pill-x", `${link.offsetLeft}px`);

      window.setTimeout(() => {
        window.location.href = href;
      }, 220);
    }

    links.forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
            link.target === "_blank" || link.getAttribute("href")?.startsWith("mailto:")) {
          return;
        }

        const currentPath = normalizePath(window.location.pathname);
        const targetPath = normalizePath(new URL(link.getAttribute("href"), window.location.href).pathname);
        if (currentPath === targetPath) {
          return;
        }

        event.preventDefault();
        animateNavTo(link, link.href);
      });
    });

    if (brand) {
      brand.addEventListener("click", (event) => {
        const currentPath = normalizePath(window.location.pathname);
        const targetPath = normalizePath(new URL(brand.getAttribute("href"), window.location.href).pathname);
        const homeLink = links.find((link) => normalizePath(new URL(link.getAttribute("href"), window.location.href).pathname) === targetPath);

        if (!homeLink || currentPath === targetPath) {
          return;
        }

        event.preventDefault();
        animateNavTo(homeLink, brand.href);
      });
    }
  }

  function slugifyPublication(item) {
    const source = (item.shortTitle || item.title || "").toLowerCase();
    return source
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function createResourceLink(label, href, className) {
    if (!href) {
      return "";
    }

    const iconMap = {
      github: resolveAssetUrl("assets/img/github-fill.png"),
      arxiv: resolveAssetUrl("assets/img/arxiv-icon.png"),
      "hf-model": resolveAssetUrl("assets/img/huggingface.png"),
      "hf-dataset": resolveAssetUrl("assets/img/huggingface.png")
    };

    const textMap = {
      github: "GitHub",
      arxiv: "arXiv",
      "hf-model": "Model",
      "hf-dataset": "Dataset"
    };

    const icon = iconMap[className];
    const text = textMap[className] || label;

    return `
      <a class="resource-link ${className}" href="${href}" target="_blank" rel="noreferrer">
        ${icon ? `<img class="resource-icon" src="${icon}" alt="" aria-hidden="true" />` : ""}
        <span>${text}</span>
      </a>
    `;
  }

  function renderHeroSlider() {
    const container = document.getElementById("hero-slider");
    if (!container || !siteData.publications.length) {
      return;
    }

    let currentIndex = 0;
    const slides = siteData.publications;

    container.innerHTML = `
      <div class="slider-stage">
        <div class="slider-track">
          ${slides
            .map(
              (item, index) => `
              <article class="slider-card" data-slide="${index}">
                <a class="slider-media" href="${item.links.arxiv}" target="_blank" rel="noreferrer">
                  <img src="${resolveAssetUrl(item.image)}" alt="${item.imageAlt || item.title}" decoding="async" loading="lazy" />
                </a>
                <div class="slider-caption">
                  <div>
                    <span class="slider-kicker">${item.venue}</span>
                    <h3>${item.shortTitle || item.title}</h3>
                    <p>${item.title}</p>
                  </div>
                  <a class="text-link" href="${item.links.arxiv}" target="_blank" rel="noreferrer">${t("paper")}</a>
                </div>
              </article>
            `
            )
            .join("")}
        </div>
      </div>
      <div class="slider-dots">
        ${slides
          .map(
            (_, index) => `
              <button
                class="slider-dot ${index === 0 ? "is-active" : ""}"
                type="button"
                data-slide-index="${index}"
                aria-label="${lang === "zh" ? "查看论文" : "Show paper"} ${index + 1}"
              ></button>
            `
          )
          .join("")}
        <button class="motion-toggle" type="button"></button>
      </div>
    `;

    const stage = container.querySelector(".slider-stage");
    const track = container.querySelector(".slider-track");
    const slideNodes = Array.from(container.querySelectorAll(".slider-card"));
    const dotNodes = Array.from(container.querySelectorAll("[data-slide-index]"));

    function syncSliderGeometry() {
      if (!stage || !track || !slideNodes.length) {
        return;
      }

      const slideWidth = stage.clientWidth;
      slideNodes.forEach((slide) => {
        slide.style.width = `${slideWidth}px`;
      });
      track.style.width = `${slideWidth * slideNodes.length}px`;
      track.style.transform = `translateX(-${currentIndex * slideWidth}px)`;
    }

    function setActiveSlide(index) {
      currentIndex = index;
      if (stage && track) {
        track.style.transform = `translateX(-${currentIndex * stage.clientWidth}px)`;
      }
      dotNodes.forEach((node, nodeIndex) => {
        node.classList.toggle("is-active", nodeIndex === currentIndex);
        node.setAttribute("aria-pressed", String(nodeIndex === currentIndex));
        slideNodes[nodeIndex].inert = nodeIndex !== currentIndex;
      });
    }

    dotNodes.forEach((button) => {
      button.addEventListener("click", () => {
        setActiveSlide(Number(button.getAttribute("data-slide-index")));
      });
    });

    setActiveSlide(0);
    syncSliderGeometry();
    window.addEventListener("resize", syncSliderGeometry);

    const hero = document.querySelector(".hero");
    const toggles = document.querySelectorAll(".motion-toggle");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = motion.matches;
    function syncMotion() {
      hero.classList.toggle("paused", paused);
      document.body.classList.toggle("motion-paused", paused);
      const label = paused
        ? (lang === "zh" ? "播放首页动画与轮播" : "Play animation and slideshow")
        : (lang === "zh" ? "暂停首页动画与轮播" : "Pause animation and slideshow");
      toggles.forEach(toggle => {
        toggle.setAttribute("aria-label", label);
        toggle.title = label;
        toggle.classList.toggle("is-paused", paused);
      });
      hero.dispatchEvent(new Event("motionchange"));
    }
    toggles.forEach(toggle => toggle.addEventListener("click", () => {
      paused = !paused;
      syncMotion();
    }));
    motion.addEventListener("change", () => {
      paused = motion.matches;
      syncMotion();
    });
    syncMotion();
    let visible = false;
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(stage);
    window.setInterval(() => {
      if (!visible || paused || document.hidden || container.matches(":hover") || stage.matches(":focus-within") ||
          document.querySelector("dialog[open]")) return;
      setActiveSlide((currentIndex + 1) % slides.length);
    }, 4500);
  }

  function renderFooter() {
    const footer = document.querySelector(".site-footer");
    if (!footer) return;
    const label = (zh, en) => lang === "zh" ? zh : en;
    const open = siteData.publications.find((paper) => paper.links.hfModel && paper.links.hfDataset);
    const join = document.querySelector(".site-nav a[target='_blank']").href;
    const columns = [
      [label("研究", "Research"), [
        [label("论文成果", "Publications"), "publications.html"],
        [label("资料库", "Library"), "library.html"],
        [label("研究图谱", "Research map"), "index.html#research-map"],
        [label("科研进展", "Milestones"), "index.html#milestones"]
      ]],
      [label("开源资源", "Open resources"), [
        ["GitHub", "https://github.com/TeleAntiFraud"],
        ["AntiFraud-SFT", open?.links.hfModel],
        [label("反诈数据集", "Dataset"), open?.links.hfDataset]
      ]],
      [label("社区", "Community"), [
        [label("社区成员", "Members"), "community.html"],
        [label("合作单位", "Partners"), "community.html#universities"],
        [label("加入我们", "Join us"), join]
      ]]
    ];
    footer.innerHTML = `
      <div class="footer-brand">${footer.innerHTML}</div>
      ${columns.map(([title, links]) => `
        <div class="footer-column">
          <strong>${title}</strong>
          ${links.filter(([, url]) => url).map(([name, url]) =>
            `<a href="${url}" ${url.startsWith("https:") ? 'target="_blank" rel="noreferrer"' : ""}>${name}</a>`
          ).join("")}
        </div>`).join("")}
    `;
  }

  function renderCommunityStats() {
    const publicationCount = document.getElementById("publication-count");
    const partnerCountHome = document.getElementById("partner-count-home");
    const memberCount = document.getElementById("member-count");
    const partnerCount = document.getElementById("partner-count");
    const { companies, schools } = siteData.partnerTotals;
    document.querySelectorAll(".partner-totals").forEach((summary) => {
      summary.innerHTML = `
        <div><dt>${lang === "zh" ? "合作公司" : "Partner companies"}</dt><dd>${companies}</dd></div>
        <div><dt>${lang === "zh" ? "合作学校" : "Partner universities"}</dt><dd>${schools}</dd></div>
      `;
    });

    if (publicationCount) {
      const count = siteData.publications.length;
      publicationCount.textContent = count >= 10 ? `${Math.floor(count / 10) * 10}+` : String(count);
    }

    if (partnerCountHome) {
      partnerCountHome.textContent = schools;
    }

    if (memberCount) {
      memberCount.textContent = String(siteData.members.length || 0);
    }

    if (partnerCount) {
      partnerCount.textContent = schools;
    }
  }

  function renderMembers() {
    const container = document.getElementById("member-grid");
    const controls = document.getElementById("member-controls");
    if (!container) {
      return;
    }

    if (!siteData.members.length) {
      container.innerHTML = `
        <article class="empty-state">
          <h3>Member cards pending</h3>
          <p>Add GitHub usernames, avatars, roles, and profile links in <code>assets/js/data.js</code>.</p>
        </article>
      `;
      if (controls) {
        controls.innerHTML = "";
      }
      return;
    }

    const roles = lang === "zh" ? {
      "Community Initiator": "社区发起人",
      "Community Administrator": "社区管理员",
      "Research Contributor": "研究贡献者"
    } : {};
    const defaultVisibleCount = 10;
    let expanded = false;

    function draw() {
      const visibleMembers =
        expanded || siteData.members.length <= defaultVisibleCount
          ? siteData.members
          : siteData.members.slice(0, defaultVisibleCount);

      container.innerHTML = visibleMembers
        .map(
          (member) => `
            <a class="member-card" data-role="${member.role || ""}" href="${member.url || "#"}" target="_blank" rel="noreferrer">
              <img class="member-avatar" src="${resolveAssetUrl(member.avatar || "")}" width="88" height="88" alt="" loading="lazy" decoding="async" />
              <div class="member-summary">
                <h3>${member.name}</h3>
                <p>${member.handle || ""}</p>
                <span class="member-role">${roles[member.role] || member.role || ""}</span>
              </div>
            </a>
          `
        )
        .join("");

      if (!controls) {
        return;
      }

      if (siteData.members.length <= defaultVisibleCount) {
        controls.innerHTML = "";
        return;
      }

      controls.innerHTML = `
        <button class="button button-secondary member-toggle" type="button" aria-controls="member-grid" aria-expanded="${expanded}">
          ${expanded ? t("collapseMembers") : t("showAllMembers", siteData.members.length)}
        </button>
      `;

      controls.querySelector(".member-toggle").addEventListener("click", () => {
        expanded = !expanded;
        draw();
        controls.querySelector(".member-toggle").focus({ preventScroll: expanded });
      });
    }

    draw();
  }

  function partnerName(partner) {
    return lang === "zh" ? partnerNameZh[partner.slug] || partner.name : partner.name;
  }

  function renderSchoolWall() {
    const list = document.getElementById("school-list");
    if (!list) return;
    const schools = partnerGroups.find((group) => group.key === "school").partners;
    list.innerHTML = schools.map((school) => `
      <li data-school="${school.logoText}">
        <a href="${school.url}" target="_blank" rel="noreferrer" title="${partnerName(school)}">
          <img src="${resolveAssetUrl(school.logo)}" alt="" width="68" height="68" decoding="sync" />
          <span>${partnerName(school)}</span>
        </a>
      </li>
    `).join("");
  }

  function renderPartners() {
    const container = document.getElementById("partner-grid");
    if (!container) {
      return;
    }

    if (!siteData.partners.length) {
      container.innerHTML = `
        <article class="empty-state">
          <h3>Partner logos pending</h3>
          <p>Add institution names, outbound links, and logo text or image references in <code>assets/js/data.js</code>.</p>
        </article>
      `;
      return;
    }

    const renderPartnerCard = (partner) => `
      <a class="partner-card" href="${partner.url || "#"}" target="_blank" rel="noreferrer" data-partner="${partner.slug || ""}">
        ${
          partner.logo
            ? `<img class="partner-logo-image" src="${resolveAssetUrl(partner.logo)}" alt="" loading="lazy" decoding="async" />`
            : `<span class="partner-logo">${partner.logoText || "LOGO"}</span>`
        }
        <h3>${partnerName(partner)}</h3>
        <p>${partner.type || ""}</p>
      </a>
    `;

    container.innerHTML = partnerGroups
      .map(({ title, partners }) => {
        if (!partners.length) {
          return "";
        }

        return `
          <section class="partner-group">
            <h3 class="partner-group-title">${title}</h3>
            <div class="partner-grid">
              ${partners.map(renderPartnerCard).join("")}
            </div>
          </section>
        `;
      })
      .join("");
  }

  syncHeaderState();
  window.addEventListener("resize", syncHeaderState);
  window.addEventListener("pageshow", () => {
    document.body.dataset.lang = lang;
    syncHeaderState();
  });
  enhanceSiteNav();
  enhanceLanguageSwitch();
  renderFooter();
  renderHeroSlider();
  renderSchoolWall();
  if (window.initResearch) {
    window.initResearch({ papers: publicationsSorted, lang, resolveAssetUrl, slugifyPublication, createResourceLink });
  }
  renderCommunityStats();
  renderMembers();
  renderPartners();
})();
