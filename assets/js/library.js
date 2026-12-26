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
  const toolTopics = {
    detect: ['诈骗检测', 'Scam detection'],
    web: ['网站检测', 'Web detection'],
    apps: ['应用分析', 'App analysis'],
    video: ['视频鉴伪', 'Video analysis'],
    bench: ['模型评测', 'Evaluation'],
    data: ['数据处理', 'Data processing']
  };
  const datasetTopics = {
    voice: ['通话诈骗', 'Phone scams'], sms: ['短信与消息', 'SMS & messaging'],
    web: ['钓鱼网页', 'Phishing websites'], video: ['诈骗视频', 'Scam videos'],
    spoof: ['语音鉴伪', 'Speech deepfakes'], apps: ['应用分析', 'App analysis']
  };
  const policyTopics = {
    law: ['法律与规章', 'Laws & regulations'],
    justice: ['司法文件', 'Judicial guidance'],
    joint: ['联合治理', 'Joint action'],
    telecom: ['通信治理', 'Telecoms'],
    finance: ['金融与支付', 'Banking & payments'],
    local: ['地方文件', 'Local measures']
  };
  const reportTopics = {
    justice: ['司法分析', 'Judicial analysis'],
    local: ['地方治理', 'Local governance'],
    telecom: ['通信治理', 'Telecom safeguards'],
    apps: ['平台研究', 'Platform research'],
    statistics: ['警务统计', 'Police statistics']
  };
  const sections = ['papers', 'datasets', 'news', 'policy', 'reports', 'code'];
  const subjectLabels = () => section === 'news' ? newsTopics
    : section === 'datasets' ? datasetTopics
    : section === 'reports' ? reportTopics
    : section === 'policy' ? policyTopics
    : section === 'code' ? toolTopics : topics;
  const subjectName = key => subjectLabels()[key][zh ? 0 : 1];
  const figures = {
    detect: 'M3 20h4m3-6v12m4-17v22m4-27v32m4-25v18m4-15v12m4-10v8m4-4h3',
    web: 'M5 30V8h30v12M5 14h30M10 11h.1m4 0h.1M11 21h7m-7 4h4m-9 5h11M31 28a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 4 5 5',
    apps: 'M10 11V7h20v26H10V11M17 10h6m-5 20h4M14 16h4v4h-4zm8 0h4v4h-4zm-8 7h4m4 0h4M6 14v9m28-9v9',
    video: 'M5 14V7h8m14 0h8v7m0 12v7h-8m-14 0H5v-7M15 12l12 8-12 8zM5 20h5m20 0h5',
    bench: 'M20 5 35 16 29 33H11L5 16 20 5v9l10 4-6 8-10 3-3-11 9-4M5 16l6 2m19 0 5-2M11 33l3-4m10-3 5 7',
    data: 'M20 5 36 13 20 21 4 13 20 5M4 20l16 8 16-8M4 27l16 8 16-8'
  };
  const repoKey = href => href?.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/?$/i)?.[1].toLowerCase();
  const toolId = tool => 'repo-' + tool.id;
  const restricted = tool => ['Research only', 'CC BY-NC 4.0'].includes(tool.license);
  const toolSort = [
    ['featured', t('精选顺序', 'Featured')], ['stars', t('星标最多', 'Most stars')],
    ['new', t('最近推送', 'Last push')], ['title', t('名称顺序', 'Name')]
  ];
  function prepareTools(feed) {
    const community = new Set((window.TAF_SITE?.publications || []).map(p => repoKey(p.links?.github)).filter(Boolean));
    const linked = new Map(papers.filter(p => repoKey(p.code)).map(p => [repoKey(p.code), p]));
    return feed.tools.filter(item => /^[\w.-]+\/[\w.-]+$/.test(item.repo) &&
      Number.isSafeInteger(item.id) && Object.hasOwn(toolTopics, item.topic)).map(item => {
      const key = item.repo.toLowerCase();
      const paper = linked.get(key);
      const search = [item.repo, item.name, item.summaryZh, item.summaryEn, item.keywords,
        ...toolTopics[item.topic], item.language, item.license, paper?.title, paper?.id].join(' ').toLowerCase();
      return {...item, paper, search, community: community.has(key)};
    });
  }

  function toolCard(item) {
    const id = toolId(item);
    const starred = saved.has(id);
    const label = saveLabel(starred);
    const name = escape(item.name);
    const base = 'https://github.com/' + escape(item.repo);
    const available = ['active', 'archived'].includes(item.state);
    const status = {
      archived: t('已归档', 'Archived'), unavailable: t('暂不可用', 'Unavailable'),
      changed: t('仓库或授权变更', 'Repository or license changed')
    };
    const license = item.state === 'changed' ? t('授权待核实','Check license')
      : item.license === 'Research only' ? t('仅限非商业研究','Noncommercial research') : escape(item.license);
    const external = (href, title, symbol) =>
      `<a href="${href}" target="_blank" rel="noopener noreferrer">${icon(symbol)}${title}</a>`;
    const figure = `<svg class="tool-figure" viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r="24" stroke-dasharray="1 4"/>
      <path transform="translate(6 6)" d="${figures[item.topic]}"/></svg>`;
    return `<article class="lib-paper lib-tool" data-id="${id}" data-subject="${item.topic}">
      <header><span>${subjectName(item.topic)}</span>
        ${item.community ? `<b class="tool-origin">${t('社区成果','Community')}</b>` : ''}
        <button data-save aria-pressed="${starred}" aria-label="${label} · ${name}" title="${label}">${icon('saved')}</button>
      </header>
      <div class="tool-title">${figure}<div>
        <h3 lang="en">${available ? `<a href="${base}" target="_blank" rel="noopener noreferrer">${name}</a>` : name}</h3>
        <p>${escape(item.repo.split('/')[0])} · ${item.mode === 'eval' ? t('科研复现','Reproduction') : t('本地部署','Local setup')}</p>
      </div></div>
      <p class="tool-description">${escape(zh ? item.summaryZh : item.summaryEn)}</p>
      <div class="tool-stats">
        <span aria-label="${item.stars} stars" title="GitHub Stars">${icon('star')}${item.stars.toLocaleString('en-US')}</span>
        <span aria-label="${item.forks} forks" title="GitHub Forks">${icon('fork')}${item.forks.toLocaleString('en-US')}</span>
        <span>${escape(item.language)}</span>
        <span class="${restricted(item) ? 'tool-limited' : ''}">${license}</span>
      </div>
      <footer>
        ${available ? external(base,'GitHub','link') + external(base+'#readme-ov-file',t('文档','Docs'),'docs') : ''}
        ${item.paper ? `<a href="?q=${item.paper.id}" title="${escape(item.paper.title)}">${icon('papers')}${t('关联论文','Paper')}</a>` : ''}
        ${item.state !== 'active' ? `<b class="tool-limited">${status[item.state] || status.unavailable}</b>` : ''}
        <time datetime="${item.pushed}" title="${t('最近推送','Last push')}">${item.pushed.replaceAll('-', '.')}</time>
      </footer>
    </article>`;
  }
  const datasetAccess = {
    open: ['直接访问', 'Open access'], terms: ['接受条款后访问', 'Accept terms'],
    request: ['需申请访问', 'Approval required']
  };
  const datasetSources = {hf: 'Hugging Face', uci: 'UCI', github: 'GitHub', androzoo: 'AndroZoo'};
  const datasetTerms = {
    zh: ['中文', 'Chinese'], en: ['英语', 'English'], audio: ['音频', 'Audio'], text: ['文本', 'Text'],
    url: ['网址', 'URLs'], html: ['网页源码', 'HTML'], tabular: ['表格特征', 'Tabular'],
    'video-annotations': ['视频标注', 'Video annotations'], apk: ['应用安装包', 'APKs']
  };
  const datasetSort = [
    ['featured', t('精选顺序', 'Featured')], ['modified', t('最新更新', 'Latest update')],
    ['downloads', t('下载最多', 'Most downloads')], ['records', t('样本最多', 'Largest datasets')],
    ['title', t('名称顺序', 'Name')]
  ];
  const datasetLicense = item => ({
    'apache-2.0': 'Apache-2.0', 'cc-by-4.0': 'CC BY 4.0', 'cc-by-nc-4.0': 'CC BY-NC 4.0'
  })[item.license] || (item.license === 'source' ? t('见来源条款', 'See source terms') : item.license);
  const formatCount = n => n.toLocaleString(zh ? 'zh-CN' : 'en-US');
  function prepareDatasets(feed) {
    const trustedSource = {hf: 'huggingface.co', uci: 'archive.ics.uci.edu', github: 'github.com', androzoo: 'androzoo.uni.lu'};
    return feed.datasets.filter(item => {
      if (!/^[a-z0-9-]+$/.test(item.id) || !Object.hasOwn(datasetTopics, item.topic) ||
          !Object.hasOwn(datasetAccess, item.access) || !Object.hasOwn(trustedSource, item.source)) return false;
      try {
        const link = new URL(item.url);
        return link.protocol === 'https:' && link.host === trustedSource[item.source];
      } catch {
        return false;
      }
    }).map(item => ({
      ...item,
      search: [item.name, item.key, datasetSources[item.source], item.summaryZh, item.summaryEn,
        ...datasetTopics[item.topic], ...datasetAccess[item.access], datasetLicense(item),
        ...item.languages.flatMap(key => datasetTerms[key] || [key]),
        ...item.modalities.flatMap(key => datasetTerms[key] || [key]), ...item.papers].join(' ').toLowerCase()
    }));
  }

  function datasetCard(item) {
    const id = recordId(item);
    const starred = saved.has(id);
    const name = escape(item.name);
    const active = item.state === 'active';
    const link = escape(item.url);
    const modalities = item.modalities.map(key => escape(datasetTerms[key]?.[zh ? 0 : 1] || key));
    const languages = item.languages.map(key => escape(datasetTerms[key]?.[zh ? 0 : 1] || key));
    const status = active ? datasetAccess[item.access][zh ? 0 : 1] :
      item.state === 'changed' ? t('来源待核实', 'Source changed') : t('来源暂不可用', 'Source unavailable');
    const license = escape(datasetLicense(item));
    const paperLinks = item.papers.filter(id => /^\d{4}\.\d{4,5}$/.test(id)).map((id, index) => {
      const inCatalog = papers.some(p => p.id === id);
      const href = inCatalog ? '?q=' + id : 'https://arxiv.org/abs/' + id;
      const label = index === 0 ? t('关联论文', 'Paper') : 'arXiv ' + id;
      return `<a href="${href}" title="arXiv ${id}">${icon('papers')}${label}</a>`;
    }).join('');
    return `<article class="lib-paper lib-dataset" data-id="${id}" data-subject="${item.topic}">
      <header><span>${subjectName(item.topic)}</span>
        <b class="dataset-access" data-access="${active ? item.access : 'inactive'}">${status}</b>
        <button data-save aria-pressed="${starred}" aria-label="${saveLabel(starred)} · ${name}" title="${saveLabel(starred)}">${icon('saved')}</button>
      </header>
      <h3 lang="en">${active ? `<a href="${link}" target="_blank" rel="noopener noreferrer">${name}</a>` : name}</h3>
      <p class="dataset-format">${[...modalities, ...languages].join(' · ')}</p>
      <p class="dataset-description">${escape(zh ? item.summaryZh : item.summaryEn)}</p>
      <dl class="dataset-facts">
        <div><dt>${t('许可','License')}</dt><dd>${license}</dd></div>
        ${item.records == null ? '' : `<div><dt>${t('样本','Samples')}</dt><dd>${formatCount(item.records)}</dd></div>`}
        ${item.downloads == null ? '' : `<div><dt>${t('下载量（近月）','Monthly downloads')}</dt><dd>${formatCount(item.downloads)}</dd></div>`}
      </dl>
      <footer>
        ${active ? `<a href="${link}" target="_blank" rel="noopener noreferrer">${icon('link')}${datasetSources[item.source]}</a>` : ''}
        ${paperLinks}
        ${item.modified ? `<time datetime="${item.modified}" title="${t('来源更新日期','Source update date')}">${item.modified.replaceAll('-', '.')}</time>` : ''}
      </footer>
    </article>`;
  }
  // Match common forms of reference numbers, e.g. 银发〔2019〕85号 and 银发[2019]85号.
  const policyText = value => value.normalize('NFKC').toLowerCase().replace(/[〔〕【】\[\]（）()《》〈〉“”]/g,'');
  function preparePolicies(feed) {
    return feed.policies.filter(p => /^[a-z0-9-]+$/.test(p.id) && /^20\d{2}$/.test(p.published) &&
      Object.hasOwn(policyTopics, p.topic) && p.title && p.publisher &&
      /^https:\/\/(?:[a-z0-9-]+\.)+gov\.cn\/[\w./%?=&-]+$/i.test(p.url)
    ).map(p => {
      const names = p.publisher.replaceAll('中国人民银行','央行').replaceAll('工业和信息化部','工信部')
        .replaceAll('最高人民法院','最高法').replaceAll('最高人民检察院','最高检');
      const shortTitle = p.title.replace('反电信网络诈骗法','反诈法').replace('帮助信息网络犯罪活动','帮信');
      const search = policyText([p.title, shortTitle, p.publisher, names, p.number, p.published,
        ...policyTopics[p.topic], p.summaryZh, p.summaryEn].join(' '));
      return {...p, search};
    });
  }

  function prepareReports(feed) {
    const source = /^https:\/\/(?:(?:[a-z0-9-]+\.)+gov\.(?:cn|mo|hk)|www\.caict\.ac\.cn|weishi\.360\.cn)\/[\w./%?=&-]+$/i;
    return feed.reports.filter(p => /^[a-z0-9-]+$/.test(p.id) && /^20\d{2}$/.test(p.published) &&
      Object.hasOwn(reportTopics, p.topic) && p.title && p.publisher && p.summaryZh && p.summaryEn &&
      source.test(p.url) && ['pdf','html'].includes(p.format) &&
      (!p.page || (Number.isInteger(p.page) && p.page > 0 && p.format === 'pdf'))
    ).map(p => {
      const aliases = p.publisher.replace('最高人民法院','最高法').replace('最高人民检察院','最高检')
        .replace('中国信息通信研究院','信通院').replace('人民代表大会','人大');
      const search = policyText([p.title, p.publisher, aliases, p.published, p.focus, p.format,
        ...reportTopics[p.topic], p.summaryZh, p.summaryEn].join(' '));
      return {...p, search};
    });
  }

  function documentCard(p) {
    const report = section === 'reports';
    const id = recordId(p);
    const starred = saved.has(id);
    const label = saveLabel(starred);
    const title = escape(p.title);
    const link = 'href="' + escape(p.url) + '" target="_blank" rel="noopener noreferrer"';
    const pdf = report ? p.format === 'pdf' : p.url.endsWith('.pdf');
    const read = report ? t('阅读原文','Read in Chinese') : t('官方原文','Original (Chinese)');
    let detail = p.number ? `<small lang="zh">${escape(p.number)}</small>` : '';
    if (report && p.page) {
      detail = `<a href="${escape(p.url)}#page=${p.page}" target="_blank" rel="noopener noreferrer">${t(`跳至第 ${p.page} 页`,`Go to p. ${p.page}`)}</a>`;
    } else if (report && p.focus) {
      const term = escape(p.focus);
      detail = `<a href="${escape(p.url)}#:~:text=${encodeURIComponent(p.focus)}" target="_blank" rel="noopener noreferrer">${t(`查找「${term}」`,`Find “${term}”`)}</a>`;
    }
    return `<article class="lib-paper lib-document ${report ? 'lib-report' : 'lib-policy'}" data-id="${id}" data-subject="${p.topic}">
      <header><span>${subjectName(p.topic)}</span><time datetime="${p.published}">${p.published}</time>
        <button data-save aria-pressed="${starred}" aria-label="${label} · ${title}" title="${label}">${icon('saved')}</button>
      </header>
      <h3 lang="zh"><a ${link}>${title}</a></h3>
      <p class="lib-authors" lang="zh">${escape(p.publisher)}</p>
      <p class="lib-summary">${escape(zh ? p.summaryZh : p.summaryEn)}</p>
      <footer><a ${link}>${icon('link')}${read}${pdf ? ' · PDF' : ''}</a>
        ${detail}
      </footer>
    </article>`;
  }

  const newsTopics = {
    alerts: ['风险预警', 'Risk alerts'],
    government: ['治理动态', 'Enforcement & policy'],
    education: ['宣传教育', 'Public education'],
    technology: ['技术前沿', 'Technology'],
    industry: ['行业动态', 'Industry'],
    research: ['学术动态', 'Research']
  };
  function validNewsSource(item) {
    if (/^gov-[0-9a-f]{24}$/.test(item.id)) {
      return /^https:\/\/(?:[a-z0-9-]+\.)+gov\.cn\/[\w./%-]+$/i.test(item.url);
    }
    return /^[\w+/]+=*:[1-9]\d*:[1-9]\d*$/.test(item.id) &&
      /^https:\/\/mp\.weixin\.qq\.com\/s(?:\/[\w-]+|\?[^#\s]+)?$/.test(item.url);
  }
  function prepareNews(feed) {
    if (!Array.isArray(feed.articles)) throw Error('Invalid news index');
    return feed.articles.filter(item =>
      validNewsSource(item) &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+08:00$/.test(item.published) &&
      item.title && item.publisher && Object.hasOwn(newsTopics, item.category)
    ).map(item => ({
      ...item, topic: item.category,
      search: [item.title, item.publisher, item.origin, item.summaryZh, item.summaryEn,
        ...newsTopics[item.category], item.published.slice(0,10)].join(' ').toLowerCase()
    })).sort((a,b) => b.published.localeCompare(a.published));
  }

  function newsCard(item) {
    const id = recordId(item);
    const starred = saved.has(id);
    const label = saveLabel(starred);
    const [year, month, day] = item.published.slice(0,10).split('-');
    const publisher = escape(item.publisher);
    const summary = zh ? item.summaryZh || item.summaryEn : item.summaryEn || item.summaryZh;
    const summaryLang = zh ? item.summaryZh ? 'zh' : 'en' : item.summaryEn ? 'en' : 'zh';
    return `<article class="lib-news" data-id="${id}" data-subject="${item.topic}">
      <time datetime="${item.published}"><span>${month}.${day}</span><small>${year}</small></time>
      <div class="news-entry">
        <header><span>${subjectName(item.topic)}</span><span lang="zh">${publisher}</span>
          <button data-save aria-pressed="${starred}" aria-label="${label} · ${escape(item.title)}" title="${label}">${icon('saved')}</button>
        </header>
        <h3 lang="zh"><a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.title)}</a></h3>
        ${summary ? `<p lang="${summaryLang}">${escape(summary)}</p>` : ''}
        <footer>
          <a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${icon('link')}${t('阅读原文','Read original')}</a>
          ${item.origin && item.origin !== item.publisher ? `<span>${t('原始来源','Original source')} <b lang="zh">${escape(item.origin)}</b></span>` : ''}
          ${item.partners ? `<span>${t('联合发布','Jointly published with')} <b lang="zh">${escape(item.partners)}</b></span>` : ''}
        </footer>
      </div>
    </article>`;
  }

  const paths = {
    star: 'M12 3l2.8 5.8 6.4.9-4.6 4.5 1 6.4-5.6-3-5.6 3 1-6.4-4.6-4.5 6.4-.9z',
    fork: 'M8 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 7v2a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7m-6 5v5m2 2a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    docs: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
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
  let tools = [], datasets = [], paperInfo = t('无法读取论文索引','Paper index unavailable');
  let toolInfo = t('无法读取工具索引','Tool index unavailable');
  let datasetInfo = t('无法读取数据集索引', 'Dataset index unavailable');
  let news = null;
  let policies = [], policyInfo = t('无法读取政策索引','Policy index unavailable');
  let reports = [], reportInfo = t('无法读取报告索引','Report index unavailable');
  let newsInfo = t('无法读取新闻索引', 'News index unavailable');
  let newsDemo = false;
  const paperSort = [...$('order').options].map(o => [o.value,o.text]);
  const paperPlaceholder = $('query').placeholder;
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
    if ($('code').checked) next.set(checkParam(), '1');
    if (section === 'code' && $('license').value) next.set('license', $('license').value);
    if (section === 'datasets' && $('access').value) next.set('access', $('access').value);
    if ($('order').selectedIndex > 0) next.set('sort', $('order').value);
    if (section !== 'news' && view !== 'grid') next.set('view', view);
    const query = next.size ? '?' + next : '';
    if (location.search !== query) history.replaceState(null, '', location.pathname + query);
    for (const a of document.querySelectorAll('.lang-switch a')) a.search = query;
  }

  const url = p => 'https://arxiv.org/abs/' + p.id;
  const checkParam = () => ({policy:'national', reports:'pdf', code:'community'})[section] || 'code';
  function saveLabel(active) {
    if (active) return t('取消收藏','Unsave');
    if (section === 'datasets') return t('收藏数据集','Save dataset');
    if (section === 'news') return t('收藏新闻','Save news');
    if (section === 'policy') return t('收藏政策','Save policy');
    if (section === 'reports') return t('收藏报告','Save report');
    return section === 'code' ? t('收藏工具','Save tool') : t('收藏论文','Save paper');
  }
  function updateSavedCount() {
    $('saved').querySelector('span').textContent = currentItems().filter(p => saved.has(recordId(p))).length;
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

  const currentItems = () => section === 'policy' ? policies
    : section === 'datasets' ? datasets
    : section === 'reports' ? reports
    : section === 'news' ? news || [] : section === 'code' ? tools : papers;
  const recordId = item => section === 'news' ? 'news-' + item.id
    : section === 'datasets' ? 'dataset-' + item.id
    : section === 'policy' ? 'policy-' + item.id
    : section === 'reports' ? 'report-' + item.id
    : section === 'code' ? toolId(item) : item.id;
  const state = {};
  function switchSection(next) {
    state[section] = {topic, q: $('query').value, sort: $('order').value,
      year: $('year').value, checked: $('code').checked, license: $('license').value, access: $('access').value};
    section = next;
    configure(state[next] || {});
  }

  function configure(options) {
    const isPolicy = section === 'policy';
    const isReport = section === 'reports';
    const isTool = section === 'code';
    const isDataset = section === 'datasets';
    const isNews = section === 'news';
    const counts = new Map();
    for (const p of currentItems()) counts.set(p.topic, (counts.get(p.topic) || 0) + 1);
    topic = counts.has(options.topic) ? options.topic : '';
    const heading = isReport ? t('报告分类','Report categories')
      : isPolicy ? t('政策分类','Policy categories') : isNews ? t('新闻分类','News categories') : isDataset ? t('数据集分类','Dataset categories')
      : isTool ? t('工具分类','Tool categories') : t('研究方向','Research topics');
    const filters = document.querySelector('.library-filters');
    filters.querySelector('h2').textContent = heading;
    filters.setAttribute('aria-label', heading);
    $('topic').setAttribute('aria-label', heading);
    $('papers').classList.toggle('tool-library', isTool);
    $('papers').classList.toggle('dataset-library', isDataset);
    $('papers').classList.toggle('news-library', isNews);
    $('info').classList.toggle('is-news-demo', isNews && newsDemo);
    $('policy-note').hidden = !isPolicy || !policies.length;
    $('report-note').hidden = !isReport || !reports.length;
    $('info').textContent = isReport ? reportInfo : isPolicy ? policyInfo : isNews ? newsInfo : isDataset ? datasetInfo : isTool ? toolInfo : paperInfo;
    $('query').placeholder = isReport ? t('搜索报告、机构、地区或关键词','Report, publisher, region or keyword')
      : isPolicy ? t('政策标题、发文机关、文号或关键词','Policy, issuer, reference or keyword')
      : isNews ? t('新闻标题、发布方或关键词','Headline, publisher or keyword')
      : isDataset ? t('数据集、语言、模态或论文编号','Dataset, language, modality or arXiv ID')
      : isTool ? t('搜索工具、用途、仓库或论文编号','Tool, task, repository or arXiv ID') : paperPlaceholder;
    $('query').setAttribute('aria-label', $('query').placeholder);
    $('query').value = (options.q || '').slice(0,160);
    $('year').hidden = isTool || isDataset || isNews;
    $('year').setAttribute('aria-label',isReport ? t('报告年份','Report year') : isPolicy ? t('文件年份','Document year') : t('提交年份','Submission year'));
    const years = new Set((isTool || isDataset || isNews ? [] : currentItems()).map(p => p.published.slice(0,4)));
    $('year').replaceChildren(new Option(t('全部年份','All years'), ''),
      ...[...years].sort().reverse().map(year => new Option(year,year)));
    $('year').value = isTool || isDataset || isNews ? '' : options.year || '';
    $('license').hidden = !isTool;
    $('license').value = ['open','limited'].includes(options.license) ? options.license : '';
    $('access').hidden = !isDataset;
    $('access').value = isDataset && Object.hasOwn(datasetAccess, options.access) ? options.access : '';
    $('code').closest('label').hidden = isDataset || isNews;
    $('code').checked = !isDataset && !isNews && !!options.checked;
    $('views').hidden = isNews;
    $('code').nextElementSibling.textContent = isReport ? t('仅看 PDF','PDF only') + ' (' + reports.filter(p => p.format === 'pdf').length + ')'
      : isPolicy ? t('仅看国家级文件','National only')
      : isTool ? t('仅看社区成果','Community only') : t('仅看有代码的论文','With code only');
    $('order').setAttribute('aria-label', t('排序方式','Sort by'));
    const newsSort = [['new',t('最新发布','Newest first')], ['old',t('最早发布','Oldest first')]];
    const documentSort = [['featured',isReport ? t('精选报告优先','Featured first') : t('重点文件优先','Featured first')],['new',t('年份从新到旧','Newest year')],['old',t('年份从旧到新','Oldest year')]];
    $('order').replaceChildren(...(isPolicy || isReport ? documentSort : isNews ? newsSort : isDataset ? datasetSort : isTool ? toolSort : paperSort).map(([value,label]) => new Option(label,value)));
    if ([...$('order').options].some(o => o.value === options.sort)) $('order').value = options.sort;
    $('more').textContent = isReport ? t('查看更多报告','Show more reports')
      : isPolicy ? t('查看更多政策','Show more policies') : isNews ? t('查看更多新闻','Show more news')
      : isDataset ? t('查看更多数据集','Show more datasets')
      : isTool ? t('查看更多工具','Show more tools') : t('查看更多论文','Show more papers');
    const subjects = ['', ...Object.keys(subjectLabels()).filter(key => counts.has(key))];
    const all = isReport ? t('全部报告','All reports') : isPolicy ? t('全部政策','All policies') : isNews ? t('全部新闻','All news') : isDataset ? t('全部数据集','All datasets')
      : isTool ? t('全部工具','All tools') : t('全部方向','All topics');
    $('topic').replaceChildren();
    $('topics').innerHTML = subjects.map(key => {
      const name = key ? subjectName(key) : all;
      const count = key ? counts.get(key) : currentItems().length;
      $('topic').add(new Option(name + ' (' + count + ')', key));
      return `<button data-topic="${key}" data-subject="${key}">${name}<span>${count}</span></button>`;
    }).join('');
  }

  function update(limit = 12) {
    const isPolicy = section === 'policy';
    const isReport = section === 'reports';
    pageSize = limit;
    const isTool = section === 'code';
    const isDataset = section === 'datasets';
    const isNews = section === 'news';
    const catalog = sections.includes(section);
    const failed = catalog && (isNews ? news === null : !currentItems().length);
    $('papers').hidden = !catalog || failed;
    $('empty').hidden = catalog && !failed;
    for (const btn of $('types').querySelectorAll('[data-type]')) {
      btn.setAttribute('aria-current', btn.dataset.type === section ? 'page' : 'false');
    }
    $('saved').setAttribute('aria-pressed', savedOnly);
    updateSavedCount();
    syncUrl();
    if (failed) {
      $('empty').innerHTML = empty(t('无法读取该栏目，请稍后重试。','This collection could not be loaded.'),
        'retry', t('重新加载','Retry'));
      return;
    }
    if (!catalog) {
      const name = categories[section];
      $('empty').innerHTML = empty(icon(section) + t(name + '栏目正在整理中。', name + ' will be available soon.'),
        'papers', t('浏览论文','Browse papers'));
      return;
    }
    if (isNews && !news.length) {
      $('items').innerHTML = empty(t('暂无已审核发布的反诈新闻。','No reviewed news has been published yet.'),
        'papers', t('浏览论文','Browse papers'));
      $('total').textContent = t('0 条新闻','0 news articles');
      $('more').hidden = true;
      return;
    }
    for (const btn of $('topics').children) btn.setAttribute('aria-pressed', btn.dataset.topic === topic);
    $('topic').value = topic;
    for (const btn of $('views').children) btn.setAttribute('aria-pressed', btn.dataset.view === view);
    const query = $('query').value;
    const terms = (isPolicy || isReport ? policyText(query) : query.toLowerCase()).trim().split(/\s+/).filter(Boolean);
    const year = $('year').value;
    const license = $('license').value;
    const access = $('access').value;
    const filtered = currentItems().filter(p =>
      (!savedOnly || saved.has(recordId(p))) && (!topic || p.topic === topic) &&
      (isDataset ? (!access || (p.state === 'active' && p.access === access))
        : isTool ? (!license || (p.state !== 'changed' && restricted(p) === (license === 'limited'))) && (!$('code').checked || p.community)
        : (!year || p.published.startsWith(year)) && (!$('code').checked || (isReport ? p.format === 'pdf' : isPolicy ? p.topic !== 'local' : p.code))) &&
      terms.every(term => p.search.includes(term)));
    const order = $('order').value;
    if ((isReport || isPolicy) && order !== 'featured') filtered.sort((a,b) => (order === 'old' ? 1 : -1) * (a.published - b.published));
    else if (order === 'old') filtered.reverse();
    if (order === 'title') filtered.sort((a,b) => (a.name || a.title).localeCompare(b.name || b.title, 'en'));
    if (order === 'stars') filtered.sort((a,b) => b.stars - a.stars);
    if (order === 'downloads') filtered.sort((a,b) => (b.downloads ?? -1) - (a.downloads ?? -1));
    if (order === 'records') filtered.sort((a,b) => (b.records ?? -1) - (a.records ?? -1));
    if (order === 'modified') filtered.sort((a,b) => (b.modified || '').localeCompare(a.modified || ''));
    if (isTool && order === 'new') filtered.sort((a,b) => b.pushed.localeCompare(a.pushed));
    const n = filtered.length;
    const resettable = topic || terms.length || year || license || access || $('code').checked;
    const total = isNews ? t(`共 <strong>${n}</strong> 条新闻`, `<strong>${n}</strong> ${n === 1 ? 'news article' : 'news articles'}`)
      : isDataset ? t(`共 <strong>${n}</strong> 个数据集`, `<strong>${n}</strong> ${n === 1 ? 'dataset' : 'datasets'}`)
      : isReport ? t(`共 <strong>${n}</strong> 份报告`, `<strong>${n}</strong> ${n === 1 ? 'report' : 'reports'}`)
      : isPolicy ? t(`共 <strong>${n}</strong> 份文件`, `<strong>${n}</strong> ${n === 1 ? 'document' : 'documents'}`)
      : isTool ? t(`共 <strong>${n}</strong> 项`, `<strong>${n}</strong> ${n === 1 ? 'tool' : 'tools'}`)
      : t(`共 <strong>${n}</strong> 篇`, `<strong>${n}</strong> ${n === 1 ? 'paper' : 'papers'}`);
    $('total').innerHTML = total + (resettable && n ? ` <button data-action="reset">${reset}</button>` : '');
    $('items').dataset.view = view;
    $('items').innerHTML = filtered.slice(0, limit).map(isPolicy || isReport ? documentCard : isNews ? newsCard : isDataset ? datasetCard : isTool ? toolCard : article).join('');
    $('more').hidden = n <= limit;
    if (!n) {
      $('items').innerHTML = resettable
        ? empty(t('未找到匹配的结果。','No results match these filters.'), 'reset', reset)
        : empty(t('点击右上角的书签，即可收藏到本浏览器。','Use the bookmark to save items in this browser.'),
          'browse', isReport ? t('浏览报告','Browse reports') : isPolicy ? t('浏览政策','Browse policies') : isNews ? t('浏览新闻','Browse news')
            : isDataset ? t('浏览数据集','Browse datasets')
            : isTool ? t('浏览工具','Browse tools') : t('浏览论文','Browse papers'));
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
    if (!sections.includes(section)) savedOnly = false;
    $('types').innerHTML = Object.entries(categories).map(([type,label]) =>
      `<button data-type="${type}">${icon(type)}${label}</button>`).join('') +
      `<button id="library-saved" title="${t('保存在当前浏览器','Stored in this browser')}">${icon('saved')}${readingList} <span></span></button>`;
    function chooseTopic(key) {
      topic = key;
      if (section === 'policy' && key === 'local') $('code').checked = false;
      update();
    }
    $('topic').onchange = () => chooseTopic($('topic').value);
    $('views').innerHTML = Object.entries(layouts).map(([key,label]) =>
      `<button data-view="${key}" title="${label}" aria-label="${label}">${icon(key)}</button>`).join('');
    configure({topic, q: params.get('q'), license: params.get('license'), access: params.get('access'), sort: params.get('sort'),
      year: params.get('year'), checked: params.has(checkParam())});
    $('query').disabled = false;
    $('query').oninput = () => {
      if (!sections.includes(section)) {
        const query = $('query').value;
        switchSection('papers');
        $('query').value = query;
      }
      update();
    };
    for (const key of ['year','order','license','access']) $(key).onchange = () => update();
    $('code').onchange = () => {
      if (section === 'policy' && $('code').checked && topic === 'local') topic = '';
      update();
    };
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
        $('items').children[index]?.querySelector('h3 a, [data-save]')?.focus({preventScroll:true});
        return;
      }
      if ('view' in data) {
        view = data.view;
        update(pageSize);
        return;
      }
      if (btn === $('saved')) {
        if (!sections.includes(section)) switchSection('papers');
        savedOnly = !savedOnly;
      } else if (data.type || data.action === 'papers') {
        switchSection(data.type || 'papers');
        savedOnly = false;
      } else if (data.action === 'retry') {
        location.reload();
        return;
      } else if (data.action === 'browse') {
        savedOnly = false;
      } else if ('topic' in data) {
        chooseTopic(data.topic);
        return;
      } else if (data.action === 'reset') {
        topic = '';
        $('query').value = $('year').value = $('license').value = $('access').value = '';
        $('code').checked = false;
      } else return;
      update();
      if (data.action) $('types').querySelector('[aria-current="page"]').focus({preventScroll:true});
    });
    update();
  }

  async function fetchIndex(name) {
    const response = await fetch(document.body.dataset.assetPrefix + 'assets/data/' + name + '.json', {cache:'no-cache'});
    if (!response.ok) throw Error(response.status);
    return response.json();
  }

  async function load() {
    $('query').disabled = true;
    const [library, catalog, datasetIndex, newsIndex, policyIndex, reportIndex] = await Promise.allSettled(
      ['library', 'tools', 'datasets', 'news', 'policies', 'reports'].map(fetchIndex));
    try {
      if (reportIndex.status === 'rejected') throw reportIndex.reason;
      const feed = reportIndex.value;
      reports = prepareReports(feed);
      if (!reports.length) throw Error('Missing reports');
      reportInfo = t(`中国反诈报告 · ${reports.length} 份 · 更新于 ${feed.updatedAt}`,
        `China · ${reports.length} reports · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.warn('Report index unavailable', error);
    }
    try {
      if (policyIndex.status === 'rejected') throw policyIndex.reason;
      const feed = policyIndex.value;
      policies = preparePolicies(feed);
      if (!policies.length) throw Error('Missing policies');
      policyInfo = t(`中国反诈政策 · ${policies.length} 份文件 · 更新于 ${feed.updatedAt}`,
        `China · ${policies.length} policy documents · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.warn('Policy index unavailable', error);
    }
    try {
      if (library.status === 'rejected') throw library.reason;
      const feed = library.value;
      papers = feed.papers.filter(p => /^\d{4}\.\d{4,5}$/.test(p.id) &&
        /^\d{4}-\d{2}-\d{2}$/.test(p.published) && Array.isArray(p.authors) && p.title);
      if (!papers.length) throw Error('Missing papers');
      papers.sort((a,b) => b.published.localeCompare(a.published) || b.id.localeCompare(a.id));
      for (const p of papers) {
        if (!Object.hasOwn(topics, p.topic)) p.topic = 'other';
        p.search = [p.title,p.id,'arXiv:'+p.id,url(p), ...p.authors, ...topics[p.topic], p.summaryZh, p.summaryEn].join(' ').toLowerCase();
      }
      paperInfo = t(`${papers.length} 篇 arXiv 预印本 · 更新于 ${feed.updatedAt}`,
        `${papers.length} arXiv preprints · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.warn('Paper index unavailable', error);
      papers = [];
    }
    try {
      if (catalog.status === 'rejected') throw catalog.reason;
      const feed = catalog.value;
      tools = prepareTools(feed);
      if (!tools.length) throw Error('Missing tools');
      toolInfo = t(`${tools.length} 款工具 · 更新于 ${feed.updatedAt}`, `${tools.length} tools · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.warn('Tool index unavailable', error);
    }
    try {
      if (datasetIndex.status === 'rejected') throw datasetIndex.reason;
      const feed = datasetIndex.value;
      datasets = prepareDatasets(feed);
      if (!datasets.length) throw Error('Missing datasets');
      datasetInfo = t(`${datasets.length} 个数据集 · 更新于 ${feed.updatedAt}`, `${datasets.length} datasets · Updated ${feed.updatedAt}`);
    } catch (error) {
      console.warn('Dataset index unavailable', error);
    }
    try {
      if (newsIndex.status === 'rejected') throw newsIndex.reason;
      const feed = newsIndex.value;
      news = prepareNews(feed);
      newsDemo = feed.demo === true;
      newsInfo = newsDemo ? t(`本地审核演练 · ${news.length} 条样例`, `Local review preview · ${news.length} sample articles`)
        : news.length ? t(`${news.length} 条新闻 · 更新于 ${feed.updatedAt}`, `${news.length} news articles · Updated ${feed.updatedAt}`)
          : t('浏览已审核的反诈新闻和风险提醒', 'Browse reviewed anti-fraud news and alerts');
    } catch (error) {
      console.warn('News index unavailable', error);
    }
    setup();
  }
  load();
})();
