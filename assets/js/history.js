(() => {
  const history = document.querySelector("#history");
  const eras = window.TAF_HISTORY;
  const language = document.body.dataset.lang === "zh" ? 0 : 1;
  const group = history.querySelector(".era-tabs");
  const panels = history.querySelector("#era-panels");
  const expand = history.querySelector(".show-eras");
  const labels = language ? ["Show all", "Collapse"] : ["展开全部", "收起"];
  const play = history.querySelector(".play-eras");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches;
  let visible = false;
  let timer;
  let active = 0;
  let expanded = false;

  group.innerHTML = eras.map(({years,label}, i) =>
    `<button type="button" aria-controls="era-${i}">
      <span class="era-years">${years}</span>
      <span class="era-dot" aria-hidden="true"></span>
      <span>${label[language]}</span>
    </button>`
  ).join("");
  panels.innerHTML = eras.map(({years,art,title,events}, i) => `
    <section class="era-panel" id="era-${i}" aria-labelledby="era-title-${i}">
      <div class="era-art" aria-hidden="true">
        <img width="480" height="320" alt="" src="${document.body.dataset.assetPrefix}assets/img/history-${art}.svg">
      </div>
      <div class="era-copy">
        <h3 id="era-title-${i}"><span>${years}</span>${title[language]}</h3>
        <ol>
          ${events.map(event => `
            <li class="era-event">
              <strong>${event[language]}${event[4] ? ` <a href="${event[4]}" target="_blank" rel="noreferrer"
                aria-label="${event[language]} · ${language ? "Related source" : "相关资料"}">↗</a>` : ""}</strong>
              <p>${event[2+language]}</p>
            </li>`).join("")}
        </ol>
      </div>
    </section>`).join("");

  function schedule() {
    clearTimeout(timer);
    const stopped = paused || document.body.classList.contains("motion-paused");
    play.hidden = expanded || document.body.classList.contains("motion-paused");
    play.textContent = language ? (stopped ? "Play" : "Pause") : (stopped ? "自动播放" : "暂停播放");
    if (stopped || expanded || !visible || document.hidden || panels.matches(":focus-within")) return;
    timer = setTimeout(() => {
      active = (active + 1) % eras.length;
      display();
    }, 12000);
  }

  play.addEventListener("click", () => {
    paused = !paused;
    schedule();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(panels);
  document.addEventListener("visibilitychange", schedule);
  panels.addEventListener("focusin", schedule);
  panels.addEventListener("focusout", () => queueMicrotask(schedule));
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    schedule();
  });
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  function display() {
    schedule();
    expand.setAttribute("aria-expanded", String(expanded));
    expand.textContent = labels[Number(expanded)];
    for (let i=0; i<eras.length; i++) {
      group.children[i].setAttribute("aria-pressed", String(i === active && !expanded));
      panels.children[i].hidden = !expanded && i !== active;
    }
  }
  [...group.children].forEach((button,i) => {
    button.addEventListener("click", () => {
      active = i;
      expanded = false;
      display();
    });
    button.addEventListener("keydown", event => {
      const next = {
        ArrowRight: (i+1) % eras.length,
        ArrowLeft: (i+eras.length-1) % eras.length,
        Home: 0, End: eras.length-1
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      group.children[next].focus();
      group.children[next].click();
    });
  });
  expand.addEventListener("click", () => {
    expanded = !expanded;
    display();
  });
  display();
})();
