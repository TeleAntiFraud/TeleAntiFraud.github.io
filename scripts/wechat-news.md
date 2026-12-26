# 公众号新闻采集

## 新闻栏目的采集、审核与上线

审核员可直接打开 `/news-review/`。官网导航没有这个入口。首次连接需要 GitHub 细粒度令牌，把资源所有者设为 TeleAntiFraud，只选 TeleAntiFraud.github.io 仓库，并给 Contents 读写权限。令牌保留在当前页面会话，刷新或关页后会清除。页面地址本身不提供权限，写入由 GitHub 授权。已有的主分支规则继续生效。

每日任务把候选元数据和等待核验的公开链接写到 `news-review-queue` 分支。审核员打开原文核对，选分类，按需填写导读，点击「通过并发布」。页面把审核结果写入主分支的 `scripts/news_approved.json`，由原有工作流生成网站索引并发布。「不收录」会记录处理状态，已经发布的稿件可用「撤下新闻」。通过和撤下都可以从页面直达资料库核对。

审核页上方的「公众号线索」可展开查看原文，仅供参考。列表日期可能与实际发文日期不同。等脚本核验微信原文后，符合条件的稿件会出现在下方「待审核」。该分支和 Actions 附件都可能被公众读取，请勿填入私有地址、凭据或内部材料。

## 审核页的分类推荐

待审核稿件按标题、已提取的正文、图片识别结果和中文导读匹配[分类词表](../news-review/category-rules.json)。旧清单没有正文线索时仍可按标题和导读推荐。采集端只在候选的 `categorySignals` 中保留命中的预设词，正文和图片识别原文不会写入队列。

分类明确时系统预选一项并标注依据。两类得分接近时需手动确认，得分相同或线索不足时留空。可按原文重点改选，手动选择优先，已通过的新闻保留原分类。只有点击「通过并发布」才提交审核结果。

区分相近类别时，可看文章主要在讲什么。提醒读者当心正在发生的骗局选「风险预警」，介绍防骗课程或宣传活动选「宣传教育」。执法、监管和部门部署选「治理动态」，行业合作、产品和服务上线选「行业动态」。介绍检测方法或系统原理选「技术前沿」，论文发表或学术交流选「学术动态」。

## 怎样发现新的公众号文章

[新闻来源](news_sources.json) 的 `wechatSources` 配置了三类公开入口。每个入口都要填写名称 `name` 和公众号标识 `biz`，再按下表选填一项。

| 入口 | 配置 | 筛选方法 |
| --- | --- | --- |
| 微信公众号公开合集 | `album` 填合集链接中的 `album_id` | 参考 [RSSHub 的公开合集解析思路](https://github.com/DIYgod/RSSHub/blob/master/lib/routes/wechat/msgalbum.ts)，读取[涉诈 App 曝光台](https://mp.weixin.qq.com/mp/appmsgalbum?__biz=MzA4MDAzNDk0Mw==&action=getalbum&album_id=3996679831474618377)可见的列表，逐条判断日期，避免置顶旧文挡住新稿。 |
| 政府反诈专栏 | `page` 填栏目网址，新域名需在 `wechat_discovery.py` 的 `LIST_HOSTS` 中登记 | 从[武汉市经信局](https://jxj.wuhan.gov.cn/ztzl/fzxxzl/fzdt/index.html)提取微信直链和日期。其他政府文章中以纯文本出现的微信链接也会被检查。 |
| 公开 RSS | `rss` 填 [Wechat2RSS 公开列表](https://wechat2rss.xlab.app/list/all)中对应订阅地址末尾的 40 位编号，去掉 `.xml` | 对中国信息安全、安全内参、威胁猎人、慢雾科技的标题做主题初筛。只用订阅条目的标题、链接和日期，忽略转载正文。 |

采集器优先核对人工输入、反诈专题和公开订阅。专栏和合集会检查近期的条目，即使标题没有反诈关键词。核验环节使用微信原文的账号标识、文章编号、发布时间、标题和正文。自动发现的原文须在标题或正文中命中主题词。核验只表明来源和时间等符合规则，内容仍需审核。不同账号转载同一事件时可能产生多条候选，审核员可选择其中的首发稿。公开入口无法保证覆盖指定公众号的所有推送。

工作流会读取上次的审核清单，跳过已有正文或媒体记录的微信文章。订阅源中暂未核验的链接单独保留在 `pendingLinks`，最多 100 条。遇到微信访问限制立即暂停该批微信文章请求，同一天不自动重复请求受限的链接，后续优先处理未尝试的文章。订阅源短时不可用仍可从上轮线索继续核对。默认保留近 30 天的线索，已核验清单独立保留最新 150 条。

本地可连续运行以下命令测试增量采集。输出路径应位于网站目录外。

```sh
python -B scripts/update_news.py collect --output ../candidates.json
python -B scripts/news_review_queue.py ../candidates.json ../queue.json
python -B scripts/update_news.py collect --previous ../queue.json --output ../next.json
```

报告中 `wechatDiscovery` 给出各入口读取的链接数和初筛数，`wechatKnownSkipped` 记录已入队而跳过的数量，`wechatVerified` 记录本轮从微信原文核验的文章数。`wechatPaused` 为真时可查看受限记录。等待核验的链接不会进入审核表或公开新闻索引。

## 定时采集和发布

[新闻工作流](../.github/workflows/news.yml) 上线后每天北京时间 09:37 在 GitHub Actions 运行，可手动补跑。[新闻来源](news_sources.json) 提供公众号入口和官方页面。脚本从官方页面及相关子页面提取公众号原文链接，也接受维护者补充的链接。遇到微信验证页、限流或官方站点不可用时记录状态，下次继续检查。公开入口的检索覆盖范围以源网站为准。

采集任务还会用配置里的主题词查询 Bing 新闻 RSS。脚本按搜索结果日期安排政府页面的核验顺序，再以原文发布日期为准。自动新闻采集默认只保留近 30 天稿件。核验政府原文时会查找其中附带的微信公众号链接，公众号仍按微信文章编号归并。公众号公开搜索的覆盖率有限，知道原文链接时可用 `--input` 补采，人工指定的公众号文章可以超出 30 天。搜索接口不可用时，既有链接和官网入口仍会继续采集。

审核页默认显示按北京时间计算的近 7 天新闻，可切换近 30 天或全部时间，并按公众号或政府网站过滤。日期以文章原文为准。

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
