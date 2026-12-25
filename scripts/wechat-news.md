# 公众号新闻采集

## 新闻栏目的采集、审核与上线

[新闻工作流](../.github/workflows/news.yml) 上线后每天北京时间 09:37 在 GitHub Actions 运行，可手动补跑。[新闻来源](news_sources.json) 提供公众号入口和官方页面。脚本从官方页面及相关子页面提取公众号原文链接，也接受维护者补充的链接。遇到微信验证页、限流或官方站点不可用时记录状态，下次继续检查。公开入口的检索覆盖范围以源网站为准。

采集任务还会用配置里的主题词查询 Bing 新闻 RSS。对政府网站候选，脚本重新读取原始 HTTPS 页面并验证标题、正文、发布日期与主题，按原文标识和重复标题去重。公众号仍按微信文章编号归并。搜索摘要仅用于发现，不能替代源站核对。搜索接口不可用时，既有链接和官网入口仍会继续采集。

采集任务对图片稿和图文混排稿运行中文 OCR，默认每篇最多 4 张图。报告注明检测、识别和失败的张数。云端安装 Tesseract 及简体中文、英文语言包。本地可用同样的 Tesseract，或安装 [本地 OCR 依赖](requirements-news-ocr.txt) 使用 RapidOCR。加 `--max-images 0` 可核对一篇文章的全部图片。维持默认参数时，云端候选附件只含公开链接和识别统计。

1. 下载 Actions 的 `news-review-candidates`，或运行采集命令。需要看 OCR 结果时在本地采集，并使用 `--include-text` 保存本地报告。
2. 更新审核表并核对来源，填写分类和必要的导读，再将对应条目标为「审核通过」。表格可复用 WorkBuddy 的字段和人工审核结果。审核人、审核意见、待审数据和 OCR 原文保留在本地。
3. 运行 `approve` 生成 [获准发布的清单](news_approved.json)。把该清单推送至主分支会触发自动发布。已发布稿件要撤下时，在审核表标为「不予收录」并重新导出清单。
4. 发布任务只根据获准清单生成 [新闻索引](../assets/data/news.json)。变动时才提交索引，并核对 GitHub Pages。采集任务的失败不会覆盖公开新闻。

```sh
python -m pip install -r scripts/requirements-news-ocr.txt
python -B scripts/update_news.py collect --ocr --include-text --output local-candidates.json
python -B scripts/update_news.py review-sheet --candidates local-candidates.json --output review.csv
python -B scripts/update_news.py approve --review review.csv --candidates local-candidates.json --output scripts/news_approved.json
python -B scripts/update_news.py publish
```

本地演练可给 `publish` 加 `--demo --output <仓库外的新闻索引路径>`，由预览服务提供这份索引。页面标明审核演练，正式索引拒绝预览标记。

## 单篇文章提取

从公开微信文章提取标题、发布号、日期、文章编号和正文。以正文容器的结束标签为边界，保留段落，忽略嵌入脚本和正文外的推荐内容。遇到新页面结构时，可用浏览器中正常取得的 HTML 离线复查。

## 使用方法

传入公众号长链接、短链接，或一份链接列表。还可以直接读取 WorkBuddy 的 `review.csv`。报告写到本地路径。

```sh
python -B scripts/collect_wechat_news.py --input urls.txt --output scan.json
python -B scripts/collect_wechat_news.py --input review.csv --output scan.json
python -B scripts/collect_wechat_news.py --html saved.html "https://mp.weixin.qq.com/s/ARTICLE" --output replay.json
```

默认只输出元数据、采集状态和正文统计。加 `--include-text` 才会输出提取文字及可供核对的媒体地址。带正文的报告供本地审核，部署时由审核流程另行生成仅含已通过条目的公开索引。

## 按采集结果处理

| 状态 | 后续处理 |
| --- | --- |
| `text_extracted` | 进入摘要草稿和人工审核。正文容器正确闭合，且提取的文字达到长度要求。是否遗漏页面内动态加载的信息仍需核对。 |
| `mixed_media` | 可以基于抓到的文字起草摘要，涉及图片、音频或视频中的事实时须先人工核对。图片链接保留给审核员。 |
| `media_only` | 先核对海报、长图、音视频或可交叉印证的官方来源。可在审核环节 OCR，核对结果后再写导读。 |
| `partial` | 正文容器未闭合、抓到的文字过少或页面超出大小上限。未闭合及过短的正文会再试一次。审核前可以离线读取已保存的页面。 |
| `metadata_only` | 使用标题、来源、日期和原文入口建立候选，导读留空。 |
| `unverified` | 网页返回的文章编号缺失，或和链接参数冲突。核实后再关联审核记录。 |
| `blocked` | 遇到验证页、访问限制或限流时暂停本批联网请求，按 Retry-After 或下一次运行重试。 |
| `retry` | 网络或页面变化导致采集失败，或本批已暂停而尚未请求。下轮可继续采集。 |
| `unavailable`、`invalid` | 检查原文是否删除、失效，或输入是否为公众号文章链接。 |

单篇提取工具在联网批次中每篇间隔 3 秒。只有明确从页面解析到文章编号的长链和短链才按该编号合并。采集报告可作为新闻审核流程的候选输入。
