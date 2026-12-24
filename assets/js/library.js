(() => {
  const $ = id => document.getElementById('library-' + id);
  const zh = document.body.dataset.lang === 'zh';
  const t = (cn, en) => zh ? cn : en;
  const categories = {
    papers: t('论文', 'Papers'), datasets: t('数据集', 'Datasets'),
    news: t('新闻', 'News'), policy: t('政策', 'Policy'),
    reports: t('报告', 'Reports'), code: t('开源工具', 'Open-source tools')
  };
  // The last field lets a search in either language match the same topics.
  const topics = {
    sms: ['短信诈骗', 'SMS scams', '短信 短信钓鱼 smishing'],
    voice: ['语音诈骗', 'Voice scams', '音频 电话 拟声 语音克隆 audio vishing phone'],
    video: ['视频与深伪', 'Video & deepfakes', '视频诈骗 深度伪造 AI换脸 deepfake'],
    web: ['钓鱼网站', 'Phishing sites', '网页 网址 phishing website url'],
    apps: ['涉诈应用', 'Fraudulent apps', '涉诈APP 应用程序 android apk'],
    social: ['社交诈骗', 'Social scams', '社交工程 交友 杀猪盘 romance'],
    finance: ['金融诈骗', 'Financial scams', '金融 投资 支付 fraud investment'],
    other: ['综合研究', 'Other research', '跨模态']
  };
  const topicName = key => topics[key][zh ? 0 : 1];
  const paths = {
    papers: 'M6 3h8l5 5v13H5V3h1M14 3v6h5M9 13h6M9 17h4',
    datasets: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
    news: 'M5 20h14a2 2 0 0 0 2-2V8h-4M3 18V4h14v14a2 2 0 0 0 2 2M3 18a2 2 0 0 0 2 2M7 8h6M7 12h6M7 16h3',
    code: 'm7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
    policy: 'M12 3v17M8 21h8M4 6h16M6 6l-4 9a5 5 0 0 0 8 0L6 6m12 0-4 9a5 5 0 0 0 8 0l-4-9M2 15h8m4 0h8',
    reports: 'M4 3v17h17M9 15V9m5 6V4m5 11v-4',
    saved: 'M6 3h12v18l-6-4-6 4z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    list: 'M8 5h13M8 12h13M8 19h13M3 5h.8M3 12h.8M3 19h.8',
    cite: 'M4 6h6v7l-4 5H3l3-5H4zm11 0h6v7l-4 5h-3l3-5h-2z',
    link: 'M6 18 18 6M7 6h11v11',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const saveKey = 'taf.library.saved';
  let papers = [], saved = new Set(), pageSize = 12;
  try {
    const ids = JSON.parse(localStorage.getItem(saveKey));
    if (Array.isArray(ids)) saved = new Set(ids);
  } catch { /* The reading list still works during this visit. */ }
  const params = new URLSearchParams(location.search);
  let section = Object.hasOwn(categories, params.get('type')) ? params.get('type') : 'papers';
  let topic = params.get('topic') || '';
  let savedOnly = params.has('saved');
  let view = params.get('view') === 'list' ? 'list' : 'grid';
  const readingList = t('我的收藏', 'Saved');
  const layouts = { grid: t('卡片视图', 'Card view'), list: t('列表视图', 'List view') };
  const reset = t('清空筛选', 'Clear filters');

  function syncUrl() {
    const next = new URLSearchParams();
    if (section !== 'papers') next.set('type', section);
    if (savedOnly) next.set('saved', '1');
    if (topic) next.set('topic', topic);
    if ($('query').value) next.set('q', $('query').value);
    if ($('year').value) next.set('year', $('year').value);
    if ($('code').checked) next.set('code', '1');
    if ($('order').value !== 'new') next.set('sort', $('order').value);
    if (view !== 'grid') next.set('view', view);
    const query = next.size ? '?' + next : '';
    if (location.search !== query) history.replaceState(null, '', location.pathname + query);
    for (const a of document.querySelectorAll('.lang-switch a')) a.search = query;
  }

  const url = p => 'https://arxiv.org/abs/' + p.id;
  const saveLabel = active => active ? t('取消收藏','Unsave') : t('收藏论文','Save paper');
  function updateSavedCount() {
    $('saved').querySelector('span').textContent = papers.filter(p => saved.has(p.id)).length;
  }
  function article(p) {
    const starred = saved.has(p.id);
    const label = saveLabel(starred);
    const snippet = zh ? p.summaryZh || p.summaryEn : p.summaryEn;
    const authors = escape(p.authors.slice(0,3).join(', '));
    const more = p.authors.length - 3;
    const link = (href, name, symbol) =>
      `<a target="_blank" rel="noopener noreferrer" href="${escape(href)}">${icon(symbol)}${name}</a>`;
    return `<article class="lib-paper" data-id="${p.id}" data-subject="${p.topic}">
      <header><span>${topicName(p.topic)}</span>
        <time datetime="${p.published}">${p.published.replaceAll('-', '.')}</time>
        <button data-save aria-pressed="${starred}" aria-label="${label} · ${escape(p.title)}" title="${label}">${icon('saved')}</button>
      </header>
      <h3 lang="en"><a href="${url(p)}" target="_blank" rel="noopener noreferrer">${escape(p.title)}</a></h3>
      ${more > 0 ? `<details><summary>${authors} <b>${t('等 ' + p.authors.length + ' 人', '+' + more + ' more')}</b></summary>
        <p>${escape(p.authors.slice(3).join(', '))}</p></details>` : `<p class="lib-authors">${authors}</p>`}
      ${snippet ? `<p class="lib-summary">${escape(snippet)}</p>` : ''}
      <footer>
        ${link(url(p),'arXiv','link')}
        ${link('https://arxiv.org/pdf/'+p.id,'PDF','download')}
        ${p.code && /^https:\/\//.test(p.code) ? link(p.code,t('代码','Code'),'code') : ''}
        <button data-cite aria-haspopup="dialog">${icon('cite')}${t('引用','Cite')}</button>
      </footer>
    </article>`;
  }

  function showCitation(p) {
    const dialog = $('citation');
    const tex = text => text.replace(/[&%$#_{}]/g, c => '\\' + c);
    const bib = `@misc{arxiv${p.id.replace('.', '')},
  title = {{${tex(p.title)}}},
  author = {${tex(p.authors.join(' and '))}},
  year = {${p.published.slice(0,4)}},
  eprint = {${p.id}},
  archivePrefix = {arXiv},
  url = {${url(p)}}
}`;
    const pre = dialog.querySelector('pre');
    const status = dialog.querySelector('p');
    pre.textContent = bib;
    status.textContent = '';
    $('download').download = p.id + '.bib';
    $('download').href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(bib);
    $('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(bib);
        status.textContent = t('已复制引用。','Citation copied.');
      } catch {
        getSelection().selectAllChildren(pre);
        status.textContent = t('已选中引用，请手动复制。','Citation selected. Copy the text manually.');
      }
    };
    dialog.showModal();
  }

  function empty(title, action, label) {
    return `<div class="lib-message"><p>${title}</p><button data-action="${action}">${label}</button></div>`;
  }

  function update(limit = 12) {
    pageSize = limit;
    const reading = section === 'papers';
    $('papers').hidden = !reading;
    $('empty').hidden = reading;
    for (const btn of $('types').querySelectorAll('[data-type]')) {
      btn.setAttribute('aria-current', btn.dataset.type === section && !savedOnly ? 'page' : 'false');
    }
    $('saved').setAttribute('aria-pressed', savedOnly);
    updateSavedCount();
    syncUrl();
    if (!reading) {
      const name = categories[section];
      $('empty').innerHTML = empty(icon(section) + t(name + '栏目正在整理中。', name + ' will be available soon.'),
        'papers', t('浏览论文','Browse papers'));
      return;
    }
    for (const btn of $('topics').children) btn.setAttribute('aria-pressed', btn.dataset.topic === topic);
    $('topic').value = topic;
    for (const btn of $('views').children) btn.setAttribute('aria-pressed', btn.dataset.view === view);
    const terms = $('query').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const year = $('year').value;
    const filtered = papers.filter(p =>
      (!savedOnly || saved.has(p.id)) && (!topic || p.topic === topic) &&
      (!year || p.published.startsWith(year)) && (!$('code').checked || p.code) &&
      terms.every(term => p.search.includes(term)));
    if ($('order').value === 'old') filtered.reverse();
    if ($('order').value === 'title') filtered.sort((a,b) => a.title.localeCompare(b.title, 'en'));
    const n = filtered.length;
    const resettable = topic || terms.length || year || $('code').checked;
    $('total').innerHTML = t(`共 <strong>${n}</strong> 篇`, `<strong>${n}</strong> ${n === 1 ? 'paper' : 'papers'}`) +
      (resettable && n ? ` <button data-action="reset">${reset}</button>` : '');
    $('items').dataset.view = view;
    $('items').innerHTML = filtered.slice(0, limit).map(article).join('');
    $('more').hidden = n <= limit;
    if (!n) {
      $('items').innerHTML = resettable
        ? empty(t('未找到匹配的论文。','No papers match these filters.'), 'reset', reset)
        : empty(t('点击论文右上角的书签，即可收藏到本浏览器。','Use the bookmark on a paper to save it in this browser.'),
          'papers', t('浏览论文','Browse papers'));
    }
  }

  function toggleBookmark(btn, id) {
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try {
      localStorage.setItem(saveKey, JSON.stringify([...saved]));
    } catch {
      $('saved').title = t('仅在本次访问期间保留', 'Saved for this visit only');
    }
    const article = btn.closest('article');
    if (!savedOnly) {
      const active = saved.has(id);
      const label = saveLabel(active);
      btn.setAttribute('aria-pressed', active);
      btn.title = label;
      btn.setAttribute('aria-label', label + ' · ' + article.querySelector('h3').textContent);
      updateSavedCount();
      return;
    }
    const next = article.nextElementSibling || article.previousElementSibling;
    update(pageSize);
    const target = next && $('items').querySelector(`[data-id="${next.dataset.id}"] [data-save]`);
    (target || $('items').querySelector('button'))?.focus({preventScroll:true});
  }

  function setup() {
    const counts = new Map();
    for (const p of papers) counts.set(p.topic, (counts.get(p.topic) || 0) + 1);
    if (!counts.has(topic)) topic = '';
    if (section !== 'papers') savedOnly = false;
    $('types').innerHTML = Object.entries(categories).map(([type,label]) =>
      `<button data-type="${type}">${icon(type)}${label}</button>`).join('') +
      `<button id="library-saved" title="${t('保存在当前浏览器','Stored in this browser')}">${icon('saved')}${readingList} <span></span></button>`;
    const subjects = ['', ...Object.keys(topics).filter(key => counts.has(key))];
    for (const key of subjects) {
      const name = key ? topicName(key) : t('全部方向','All topics');
      $('topic').add(new Option(name + ' (' + (key ? counts.get(key) : papers.length) + ')', key));
    }
    $('topic').onchange = () => { topic = $('topic').value; update(); };
    $('topics').innerHTML = subjects.map(key =>
      `<button data-topic="${key}" data-subject="${key}">${key ? topicName(key) : t('全部方向','All topics')}<span>${key ? counts.get(key) : papers.length}</span></button>`).join('');
    $('views').innerHTML = Object.entries(layouts).map(([key,label]) =>
      `<button data-view="${key}" title="${label}" aria-label="${label}">${icon(key)}</button>`).join('');
    const years = new Set(papers.map(p => p.published.slice(0,4)));
    $('year').add(new Option(t('全部年份', 'All years'), ''));
    for (const year of years) $('year').add(new Option(year, year));
    if (years.has(params.get('year'))) $('year').value = params.get('year');
    if (['title','old'].includes(params.get('sort'))) $('order').value = params.get('sort');
    $('code').checked = params.has('code');
    $('query').value = (params.get('q') || '').slice(0,160);
    $('query').disabled = false;
    $('query').oninput = () => { section = 'papers'; update(); };
    for (const key of ['year','order','code']) $(key).onchange = () => update();
    document.addEventListener('keydown', event => {
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey &&
          event.target !== $('query') && !$('citation').open) {
        event.preventDefault();
        $('query').focus();
      }
    });
    document.getElementById('library').addEventListener('click', event => {
      const btn = event.target.closest('button');
      if (!btn) return;
      const data = btn.dataset;
      if ('save' in data) return toggleBookmark(btn, btn.closest('article').dataset.id);
      if ('cite' in data) return showCitation(papers.find(p => p.id === btn.closest('article').dataset.id));
      if (btn === $('more')) {
        const index = pageSize;
        update(index + 12);
        $('items').children[index].querySelector('h3 a').focus({preventScroll:true});
        return;
      }
      if ('view' in data) {
        view = data.view;
        update(pageSize);
        return;
      }
      if (btn === $('saved')) {
        section = 'papers';
        savedOnly = !savedOnly;
      } else if (data.type || data.action === 'papers') {
        section = data.type || 'papers';
        savedOnly = false;
      } else if ('topic' in data) {
        topic = data.topic;
      } else if (data.action === 'reset') {
        topic = '';
        $('query').value = $('year').value = '';
        $('code').checked = false;
      } else return;
      update();
      if (data.action) $('types').querySelector('[data-type="papers"]').focus({preventScroll:true});
    });
    update();
  }

  async function load() {
    $('query').disabled = true;
    try {
      const response = await fetch(document.body.dataset.assetPrefix + 'assets/data/library.json', {cache:'no-cache'});
      if (!response.ok) throw Error(response.status);
      const feed = await response.json();
      papers = feed.papers.filter(p => /^\d{4}\.\d{4,5}$/.test(p.id) &&
        /^\d{4}-\d{2}-\d{2}$/.test(p.published) && Array.isArray(p.authors) && p.title);
      if (!papers.length) throw Error('Missing papers');
      papers.sort((a,b) => b.published.localeCompare(a.published) || b.id.localeCompare(a.id));
      for (const p of papers) {
        if (!Object.hasOwn(topics, p.topic)) p.topic = 'other';
        p.search = [p.title,p.id,'arXiv:'+p.id,url(p), ...p.authors, ...topics[p.topic], p.summaryZh, p.summaryEn].join(' ').toLowerCase();
      }
      $('info').textContent = t(`${papers.length} 篇 arXiv 预印本 · 更新于 ${feed.updatedAt}`,
        `${papers.length} arXiv preprints · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.error('Library unavailable', error);
      $('info').textContent = t('暂时无法读取资料库。','Could not load the collection.');
      $('empty').hidden = false;
      $('empty').innerHTML = empty(t('请检查网络连接后重试。','Check your connection and try again.'),
        'retry', t('重新加载','Retry'));
      $('empty').querySelector('button').onclick = () => location.reload();
      return;
    }
    setup();
  }
  load();
})();
