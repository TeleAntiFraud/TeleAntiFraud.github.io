import {recommend} from './category.js?v=1';

const $ = id => document.getElementById(id);
const repo = 'https://api.github.com/repos/TeleAntiFraud/TeleAntiFraud.github.io';
const approvedPath = '/contents/scripts/news_approved.json';
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const demo = local && new URLSearchParams(location.search).get('demo') === '1';
const labels = { pending: '待审核', approved: '已通过', rejected: '不收录' };
const channelLabels = {wechat: '微信公众号', government: '政府网站'};
const chinaDay = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'});
const categories = {
  alerts: '风险预警', government: '治理动态', education: '宣传教育',
  technology: '技术前沿', industry: '行业动态', research: '学术动态'
};
const seen = { token: '', queue: [], catalog: {articles: []}, sha: '', selected: '', filter: 'pending', busy: false, feedback: 0 };
const manualCategories = new Map();
let categoryRules;

function notice(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

async function request(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(20000), ...options });
  if (!response.ok) {
    const error = new Error('GitHub API returned ' + response.status);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function github(path, options = {}) {
  return request(repo + path, {
    ...options,
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + seen.token,
      ...(options.body ? {'Content-Type': 'application/json'} : {}) }
  });
}

function encode(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n');
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decode(file) {
  if (file.encoding !== 'base64' || typeof file.content !== 'string') throw Error('Unexpected file response');
  const bytes = Uint8Array.from(atob(file.content), value => value.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
}

async function remoteQueue() {
  try {
    return decode(await github('/contents/news-review-queue.json?ref=news-review-queue'));
  } catch (error) {
    if (error.status === 404) return {results: []};
    throw error;
  }
}

async function loadFiles() {
  const [queue, file, rules] = await Promise.all([
    demo ? request('/__news_review_demo__/queue') : remoteQueue(),
    demo ? request('/__news_review_demo__/approved') : github(approvedPath + '?ref=main'),
    request('./category-rules.json', {signal: AbortSignal.timeout(4000)}).catch(() => null)
  ]);
  categoryRules = rules;
  const catalog = demo ? file.catalog : decode(file);
  if (!Array.isArray(queue.results) || !Array.isArray(catalog.articles)) throw Error('Invalid news files');
  seen.queue = queue.results;
  showDiscovery(queue.pendingLinks || []);
  $('queue-date').hidden = !queue.updatedAt;
  $('queue-date').textContent = queue.updatedAt ? '清单更新于 ' + queue.updatedAt : '';
  seen.catalog = catalog;
  seen.sha = file.sha;
}

function showDiscovery(links) {
  const list = $('discovery-links');
  list.replaceChildren();
  for (const lead of links) {
    const href = originalUrl(lead.url);
    if (!href || new URL(href).hostname !== 'mp.weixin.qq.com') continue;
    const row = document.createElement('li');
    const date = document.createElement('span');
    date.textContent = lead.rank ? lead.date : '日期待核对';
    const title = document.createElement('a');
    title.href = href;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    title.textContent = lead.title || '查看微信原文';
    const source = document.createElement('span');
    source.textContent = lead.source;
    row.append(date, title, source);
    list.append(row);
  }
  $('discovery-count').textContent = list.childElementCount + ' 条公众号线索等待系统核验';
  $('discovery').hidden = !list.childElementCount;
}

function originalUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (url.hostname === 'mp.weixin.qq.com' && /^\/s(?:\/[\w-]+)?\/?$/.test(url.pathname)) return url.href;
    if (/^(?:[a-z0-9-]+\.)+gov\.cn$/i.test(url.hostname)) return url.href;
  } catch { /* Invalid candidate URL. */ }
  return null;
}

function items() {
  const candidates = new Map();
  for (const row of seen.queue) {
    if (!row.article_id || !originalUrl(row.url)) continue;
    candidates.set(row.article_id, { id: row.article_id, title: row.title, url: row.url,
      publisher: row.publisher_account, published: row.publish_time, capture: row, state: 'pending' });
  }
  for (const id of seen.catalog.rejectedIds || []) {
    if (candidates.has(id)) candidates.get(id).state = 'rejected';
  }
  for (const row of seen.catalog.articles) {
    if (originalUrl(row.url)) candidates.set(row.id, {...candidates.get(row.id), ...row, state: 'approved'});
  }
  return [...candidates.values()].sort((a,b) => b.published.localeCompare(a.published));
}

function queue() {
  const days = Number($('period').value);
  const current = Object.fromEntries(chinaDay.formatToParts().map(part => [part.type, part.value]));
  const today = [current.year, current.month, current.day].join('-');
  const start = days ? new Date(Date.parse(today) - (days - 1) * 86400000).toISOString().slice(0,10) : '';
  const channel = $('channel').value;
  const all = items().filter(item => item.published.slice(0,10) >= start && (!channel || sourceChannel(item) === channel));
  for (const button of document.querySelectorAll('[data-filter]')) {
    const key = button.dataset.filter;
    button.setAttribute('aria-pressed', String(seen.filter === key));
    button.querySelector('span').textContent = all.filter(item => item.state === key).length;
  }
  const term = $('search').value.toLowerCase().trim();
  const shown = all.filter(item => item.state === seen.filter &&
    [item.title, item.publisher].join(' ').toLowerCase().includes(term));
  if (!shown.some(item => item.id === seen.selected)) seen.selected = shown[0]?.id || '';
  $('queue').replaceChildren(...shown.map(item => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = item.id;
    button.setAttribute('aria-current', String(item.id === seen.selected));
    button.append(item.title);
    const line = document.createElement('span');
    line.className = 'item-info';
    const source = document.createElement('span');
    source.className = 'item-channel';
    source.textContent = channelLabels[sourceChannel(item)];
    line.append(item.published.slice(0,10), source);
    button.append(line);
    row.append(button);
    return row;
  }));
  $('queue-empty').hidden = Boolean(shown.length);
  $('queue-empty').textContent = term ? '没有符合搜索条件的新闻。'
    : '当前时间和渠道下' + (seen.filter === 'pending' ? '暂无待审新闻。' : '暂无此状态的新闻。');
  details(shown.find(item => item.id === seen.selected));
}

function sourceChannel(item) {
  return item.id.startsWith('gov-') ? 'government' : 'wechat';
}

function showRecommendation(item) {
  const select = $('category');
  const hint = $('category-hint');
  const use = $('use-category');
  use.hidden = true;
  for (const option of select.options) {
    if (option.value) option.textContent = categories[option.value];
  }
  if (item.state !== 'pending') {
    hint.textContent = '';
    return;
  }
  let suggestion;
  try {
    suggestion = recommend(categoryRules, item.title, item.capture?.categorySignals, $('summary-zh').value);
  } catch {
    hint.textContent = '暂时无法推荐，请手动选择分类。';
    return;
  }
  // A new suggestion may replace only an automatic choice for this candidate.
  const manual = manualCategories.has(item.id);
  if (!manual) select.value = '';
  if (!suggestion) {
    hint.textContent = '分类依据不足，请核对原文后选择。填写中文导读可补充线索。';
    return;
  }
  if (suggestion.tie) {
    hint.textContent = '内容同时涉及' + suggestion.tie.map(key => '「' + categories[key] + '」').join('和') +
      '，请按原文重点选择。';
    return;
  }
  const {key, source, terms, preselect} = suggestion;
  const label = categories[key];
  const option = [...select.options].find(option => option.value === key);
  option.textContent = label + '（推荐）';
  if (!manual && preselect) select.value = key;
  const reason = source + '中出现' + terms.map(term => '「' + term + '」').join('、');
  hint.textContent = (select.value === key ? '' : '推荐「' + label + '」。') + reason +
    (preselect ? '。' : '。分类接近，请核对原文。');
  use.hidden = select.value === key;
  use.onclick = () => {
    select.value = key;
    select.dispatchEvent(new Event('change'));
    select.focus();
  };
}

function details(item) {
  $('detail').hidden = !item;
  $('detail-empty').hidden = Boolean(item);
  if (!item) return;
  $('article-title').textContent = item.title;
  $('article-source').textContent = item.publisher + ' · ' + channelLabels[sourceChannel(item)];
  $('article-state').textContent = labels[item.state];
  $('article-time').dateTime = item.published;
  $('article-time').textContent = item.published.slice(0,10);
  $('article-url').href = originalUrl(item.url);
  const capture = item.capture;
  const OCR = capture?.ocr;
  $('coverage').hidden = !capture;
  const captureLabel = {media_only: '图片稿', mixed_media: '图文稿', text_extracted: '提取到正文',
    metadata_only: '仅元数据', partial: '正文需复核'};
  $('coverage').textContent = capture ? [
    captureLabel[capture.status] || '采集信息待核对',
    Number.isInteger(capture.body_chars) ? '已提取 ' + capture.body_chars + ' 个正文字符' : '',
    OCR ? 'OCR 已识别 ' + OCR.recognized + '/' + OCR.detected + ' 张' : '',
  ].filter(Boolean).join(' · ') : '';
  $('category').value = item.category ?? manualCategories.get(item.id) ?? '';
  $('summary-zh').value = item.summaryZh || '';
  $('summary-en').value = item.summaryEn || '';
  showRecommendation(item);
  $('summary-en').closest('details').open = Boolean(item.summaryEn);
  $('approve').textContent = item.state === 'approved' ? '保存并更新官网' : '通过并发布';
  $('reject').hidden = item.state === 'rejected';
  $('reject').textContent = item.state === 'approved' ? '撤下新闻' : '不收录';
  $('restore').hidden = item.state !== 'rejected';
}

function describeError(error) {
  if (error.status === 401) return '令牌无效或已过期，请重新连接。';
  if (error.status === 403 || error.status === 404) return '无法访问仓库，请检查令牌的仓库范围和 Contents 写权限。';
  if (error.status === 409 || error.status === 422) return '清单可能刚被其他人更新，请刷新后重新审核。';
  return '操作没有完成，请检查连接后重试。';
}

async function refresh() {
  if (seen.busy) return;
  try {
    await loadFiles();
    queue();
    notice('审核清单已更新。');
  } catch (error) {
    notice(describeError(error), true);
  }
}

async function waitForPublic(id, article, ticket) {
  for (let attempt = 0; attempt < (demo ? 2 : 15); attempt++) {
    try {
      const index = await request('../assets/data/news.json');
      const visible = index.articles.find(item => item.id === id);
      const matches = article ? visible && ['category', 'summaryZh', 'summaryEn'].every(key => visible[key] === article[key]) : !visible;
      if (matches) {
        if (ticket === seen.feedback) notice(article ? '已发布，在资料库可以查看。' : '资料库已完成更新。');
        return;
      }
    } catch { /* The previous public index may still be cached. */ }
    if (ticket !== seen.feedback) return;
    await new Promise(resolve => setTimeout(resolve, demo ? 500 : 4000));
  }
  if (ticket === seen.feedback) notice('审核已保存，等待 GitHub Pages 发布。');
}

async function decide(action) {
  if (seen.busy) return;
  const item = items().find(candidate => candidate.id === seen.selected);
  if (!item) return;
  if (action === 'reject' && item.state === 'approved' && !confirm('撤下这条已发布的新闻？')) return;
  const next = {...seen.catalog, articles: seen.catalog.articles.filter(row => row.id !== item.id)};
  const rejected = new Set(next.rejectedIds || []);
  const category = $('category').value;
  let article;
  if (action === 'approve') {
    if (!Object.hasOwn(categories, category)) return;
    const compact = value => value.trim().replace(/\s+/g, ' ');
    article = {id:item.id, title:item.title, publisher:item.publisher, published:item.published,
      url:item.url, category, summaryZh:compact($('summary-zh').value), summaryEn:compact($('summary-en').value),
      origin:item.origin || '', partners:item.partners || ''};
    next.articles.push(article);
  }
  if (action === 'reject') rejected.add(item.id);
  else rejected.delete(item.id);
  next.articles.sort((a,b) => a.id.localeCompare(b.id));
  if (rejected.size) next.rejectedIds = [...rejected].sort();
  else delete next.rejectedIds;
  const ticket = ++seen.feedback;
  seen.busy = true;
  for (const button of $('review-form').querySelectorAll('button')) button.disabled = true;
  $('disconnect').disabled = true;
  notice('正在保存审核结果…');
  try {
    const response = demo
      ? await request('/__news_review_demo__/approved', {method:'PUT', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({catalog:next, sha:seen.sha})})
      : await github(approvedPath, {method:'PUT', body:JSON.stringify({
        message: {approve:'Approve reviewed anti-fraud news',reject:'Exclude reviewed anti-fraud news',restore:'Restore news candidate for review'}[action],
        content:encode(next), sha:seen.sha, branch:'main'
      })});
    seen.catalog = next;
    manualCategories.delete(item.id);
    seen.sha = demo ? response.sha : response.content.sha;
    if (action === 'restore') {
      seen.filter = 'pending';
      $('search').value = '';
    }
    queue();
    notice('审核已保存。' + (article || item.state === 'approved' ? '正在更新资料库…' : ''));
    if (article || item.state === 'approved') void waitForPublic(item.id, article, ticket);
  } catch (error) {
    notice(describeError(error), true);
  } finally {
    seen.busy = false;
    $('disconnect').disabled = false;
    for (const button of $('review-form').querySelectorAll('button')) button.disabled = false;
  }
}

async function connect(token) {
  seen.token = token;
  $('login').querySelector('button').disabled = true;
  try {
    if (!demo) {
      const account = await request('https://api.github.com/user', {
        headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token}});
      if (!account.login) throw Error('Missing user');
      const target = await github('');
      if (target.permissions?.push === false) {
        const error = new Error('Repository is read-only');
        error.status = 403;
        throw error;
      }
    }
    await loadFiles();
    $('login').hidden = true;
    $('workspace').hidden = false;
    $('disconnect').hidden = demo;
    queue();
    notice('');
  } catch (error) {
    seen.token = '';
    notice(describeError(error), true);
  } finally {
    $('login').querySelector('button').disabled = false;
  }
}

$('category').replaceChildren(new Option('请选择分类',''), ...Object.entries(categories).map(([key,label]) => new Option(label,key)));
function updateRecommendation() {
  const item = items().find(candidate => candidate.id === seen.selected);
  if (item) showRecommendation(item);
}
$('category').addEventListener('change', () => {
  manualCategories.set(seen.selected, $('category').value);
  updateRecommendation();
});
$('summary-zh').addEventListener('input', updateRecommendation);
$('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const token = $('token').value.trim();
  $('token').value = '';
  if (token) void connect(token);
});
$('disconnect').addEventListener('click', () => location.reload());
$('reload').addEventListener('click', refresh);
$('search').addEventListener('input', () => { if (!seen.busy) queue(); });
for (const id of ['period', 'channel']) $(id).addEventListener('change', () => { if (!seen.busy) queue(); });
document.querySelector('.filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button || seen.busy) return;
  seen.filter = button.dataset.filter;
  $('search').value = '';
  queue();
});
$('queue').addEventListener('click', event => {
  const button = event.target.closest('[data-id]');
  if (!button || seen.busy) return;
  seen.selected = button.dataset.id;
  queue();
  $('article-title').focus();
});
$('review-form').addEventListener('submit', event => {
  event.preventDefault();
  void decide('approve');
});
$('reject').addEventListener('click', () => void decide('reject'));
$('restore').addEventListener('click', () => void decide('restore'));

if (demo) {
  $('intro-copy').textContent = '本地演练。审核结果只会更新本地资料库预览。';
  void connect('');
}
