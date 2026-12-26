// Run with node --test scripts/test_news_category.mjs (Node 22.7+).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {recommend} from '../news-review/category.js';

const rules = JSON.parse(readFileSync(new URL('../news-review/category-rules.json', import.meta.url)));

test('use the main event, not the publisher, across all six categories', () => {
  for (const [title, expected] of [
    ['银行开展反诈宣传进校园活动', 'education'],
    ['银行反诈服务正式上线', 'industry'],
    ['警惕冒充客服的新骗局', 'alerts'],
    ['召开信息通信行业反诈工作会议', 'government'],
    ['多模态鉴伪技术解析', 'technology'],
    ['学术会议发布反诈研究成果', 'research'],
  ]) {
    const result = recommend(rules, title);
    assert.equal(result.key, expected);
    assert.equal(result.preselect, true);
  }
});

test('body, OCR and reviewer summary can supplement an uninformative title', () => {
  assert.equal(recommend(rules, '最新消息', {body:['专项整治']}).source, '正文');
  assert.equal(recommend(rules, '最新消息', {ocr:['高风险App']}).source, '图片识别');
  assert.equal(recommend(rules, '最新消息', {}, '组织反诈讲座').source, '导读');
});

test('ambiguous and context-only evidence cannot silently decide the category', () => {
  assert.equal(recommend(rules, '反诈新闻'), null);
  assert.equal(recommend(rules, '公安机关', {body:['治理'], ocr:['通报']}), null);
  assert.equal(recommend(rules, '专项整治与反诈宣传').tie.length, 2);
  const close = recommend(rules, '最新消息', {body:['专项整治'], ocr:['反诈宣传','宣讲']});
  assert.equal(close.key, 'education');
  assert.equal(close.preselect, false);
});
