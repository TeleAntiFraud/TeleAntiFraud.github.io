// Strong phrases describe the main event. Context alone never preselects a category.
export function recommend(rules, title, signals = {}, summary = '') {
  const compact = text => text.replace(/[ \t\u3000]+/g, '').toLowerCase();
  const matches = text => {
    const normalized = compact(text);
    return term => normalized.includes(term.toLowerCase());
  };
  const sources = [
    ['标题', matches(title), 6],
    ['导读', matches(summary), 4],
    ['正文', term => signals.body?.includes(term), 3],
    ['图片识别', term => signals.ocr?.includes(term), 3]
  ];
  const ranked = [];
  for (const [key, rule] of Object.entries(rules)) {
    const evidence = [];
    for (const [name, contains, weight] of sources) {
      const strong = rule.strong.filter(contains);
      const terms = strong.length ? strong : rule.context.filter(contains);
      if (!terms.length) continue;
      // Count each source once so a long article or repeated slogan cannot dominate.
      const score = strong.length ? weight + Math.min(1, strong.length - 1) : 1;
      evidence.push({name, score, terms: terms.slice(0, 2)});
    }
    if (!evidence.length) continue;
    evidence.sort((a,b) => b.score - a.score);
    const best = evidence[0];
    const score = best.score === 1 ? Math.min(2, evidence.length)
      : best.score + Math.min(2, evidence.length - 1);
    ranked.push({key, evidence: best, score});
  }
  ranked.sort((a,b) => b.score - a.score);
  const [first, second] = ranked;
  if (!first || first.evidence.score < 3) return null;
  const margin = first.score - (second?.score || 0);
  if (!margin) return {tie: [first.key, second.key]};
  return {key: first.key, source: first.evidence.name, terms: first.evidence.terms,
    preselect: margin >= 2};
}
