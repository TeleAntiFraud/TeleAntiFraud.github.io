# 资料库维护

## 数据集

中英文「数据集」栏目共用 [datasets.json](../assets/data/datasets.json)。索引包含双语描述、模态、语言、许可、访问方式、可核实的样本规模、原始来源和关联论文。国内外来源的许可适用范围以数据发布方为准。Hugging Face 下载量为近月统计。

[Sync research datasets](../.github/workflows/datasets.yml) 发布后每天北京时间 09:13 同步。周一和手动运行可检索 Hugging Face 新候选。Hugging Face API 更新下载量、许可、更新时间及开放状态，UCI API 更新样本规模及更新时间，GitHub API 检查数据发布仓库及推送时间，AndroZoo 检查官方访问说明页。抓取限于公开元数据，不请求样本文件。遇到接口错误时保留上一版索引。来源消失或无法确认身份时保留条目并停用直达链接。

运行摘要列出带有许可标记的候选，可用 arXiv 标签辅助定位资料库中的相关论文。收录时人工核对发布方、许可与隐私处理，在 JSON 中补充双语描述。已收录数据自动同步到 main，只有索引变化时才提交，随后核对 Pages 版本。

```sh
python3 -B scripts/update_datasets.py --check
python3 -B scripts/update_datasets.py --dry-run --discover
```

## 中国反诈政策

中英文资料库的 `?type=policy` 读取 [policies.json](../assets/data/policies.json)。文件按重点阅读顺序排列，`published` 使用文件发布或修订年份，`updatedAt` 为索引更新日期。按发文机关、文号、标题和版本去重。相同文件的不同转载只保留一个官方链接。保留已有条目的稳定 ID，以免浏览器收藏失效。

使用 PowerShell 7 在仓库根目录运行以下命令。第一条仅提取指定官方网页的候选信息，第二条重新检查全部已收录链接。两者均不写入索引。

```powershell
./scripts/collect_policies.ps1 -Url 'https://www.court.gov.cn/fabu/xiangqing/310161.html'
./scripts/collect_policies.ps1 | Format-Table id,status,pageTitle
```

标题匹配仅说明页面包含该标题。文号线索可能属于被引用的其他文件。遇到 PDF、扫描件、跳转或标题不符时需打开原文复核。确认原文、发文机关、适用地区、条款及期限后再编写双语导读。地方文件统一归入 `local`，其他分类仅放国家级材料。仅提及文件的报道、政策解读和个案公示不收录。收录不表示文件当前有效。用 `python -B -m unittest discover -s scripts` 检查索引，不自动发布。

## 开源工具

[中文工具页](https://teleantifraud.github.io/zh/library.html?type=code) 和[英文工具页](https://teleantifraud.github.io/library.html?type=code) 读取同一份 [tools.json](../assets/data/tools.json)。浏览器直接读取本站的静态文件，不需要 GitHub token。按 GitHub 仓库地址匹配 `library.json` 的论文链接及 `assets/js/data.js` 的社区成果。

[Sync research tools](../.github/workflows/tools.yml) 在发布到 main 后每天北京时间 08:47 运行，周一增加发现任务。也可在 Actions 中选择 Run workflow 并勾选 discover。采集脚本、工具数据或工作流变化时同样执行完整检查。运行时使用 GitHub 自带的令牌，只有 `assets/data/tools.json` 会被自动提交。网页回读会检查发布的文件是否与本次索引一致。

- 日常同步 GitHub 主语言、Stars、Forks、最近推送日期和归档状态。404 时保留条目并隐藏外链。仓库编号、所有者、路径或许可变化后暂停该条目的外链，核实后再修改配置。检查未能完成或全部仓库不可用时保留原文件。索引未变化时不更新日期，不产生空提交。
- 每周按反诈关键词搜索公开仓库，同时检查论文已有的 GitHub 链接。自动收录须同时满足论文已有代码链接、支持的研究主题、仓库 README 回链同一 arXiv 编号、有反诈说明及使用指引、代码主语言和可识别的开源许可。跳过分叉、已归档和不可用项目。其余候选只进入 Actions 摘要。论文采集不会自动补写 GitHub 地址，因此仅搜索命中的项目需要维护者核实关联。脚本不下载或执行第三方项目代码。
- 手动维护可参考首条记录。保留 GitHub 的数字仓库编号与所有者编号，填写双语简介、分类和运行方式。`spdx` 记录 GitHub 的许可识别值。`NOASSERTION` 项须人工核对仓库根目录 LICENSE 并在 `licenseDigest` 记录文件原始字节的 SHA-256。科研限定项目不自动加入，界面单独标注。代码许可不能覆盖所有模型和数据。

在仓库根目录执行以下命令，第二条只联网预览，去掉 `--dry-run` 将更新本地索引。GitHub API 限流时等额度恢复后再运行。

```sh
python3 -B scripts/update_tools.py --check
python3 -B scripts/update_tools.py --dry-run --discover
python3 -B -m unittest discover -s scripts
```

## 论文

[同步任务](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/actions/workflows/library.yml) 默认自动筛选并发布。每天北京时间 07:23 在 GitHub 运行，可能有调度延迟，无需开启本机。采集脚本、测试或工作流推送到 main 时也会运行。需要补跑时选择 Sync arXiv papers → Run workflow → main。

## 收录规则与发布

1. 从 [arXiv API](https://info.arxiv.org/help/api/user-manual.html) 按首次提交日期检索标题匹配的最新 100 条。标题直接命中电话、短信诈骗等主题可收录。宽泛的诈骗和钓鱼词还要求标题或摘要出现通信场景。规则见 [update_library.py](update_library.py) 的 DIRECT、TERMS 和 CHANNEL。
2. 过滤带有撤稿标记的候选与排除名单中的编号，按不含版本号的 arXiv ID 去重。新记录仅收录编号、标题、作者、首次提交日期和主题。已收录记录只同步标题、作者和日期，保留原有导读、分类和代码链接。自动筛选可能漏收或误收，不评估论文质量，也不会自动删除历史记录。
3. 校验格式并对比正式库，只允许本次通过筛选的记录和字段变化。失败时停止推送，无变化时不产生提交。只有 `assets/data/library.json` 会被机器人推送至 main。论文成果页的数据单独维护。
4. 工作流检查[在线索引](https://teleantifraud.github.io/assets/data/library.json)，如有差异就[请求 Pages 构建](https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build)并等待文件一致。发布失败时检查 Actions 日志并重新运行，即使没有新增也会复查同步。若 main 有并发更新，重新运行最新 main，勿强推。

运行摘要列出命中数、收录总数及本次变动，可按编号检查[中文资料库](https://teleantifraud.github.io/zh/library.html)和[英文资料库](https://teleantifraud.github.io/library.html)。网页的更新日期只在索引变化时刷新。发现误收或后续撤稿时，在 main 的索引中移除对应记录，同时把不带版本号的编号加入顶层 `excludedIds` 数组，避免下次收回。

## 中国反诈报告

中英文报告页共用 `assets/data/reports.json`。优先收录中国大陆和港澳地区发布的电信网络诈骗专题研究、白皮书、司法统计和地方治理报告。综合报告必须有实质性的反诈分析，并提供具体章节或查找词。只发布消息、没有分析正文的页面不入库。保留来源网址、自写中英文摘要和原文定位，不在网站托管原始附件。

在仓库根目录使用 PowerShell 7.2 或以上版本，可逐条复核现有索引或检查新来源。

```powershell
./scripts/collect_reports.ps1 | Format-Table ids,status,error
./scripts/collect_reports.ps1 -Url 'https://www.spp.gov.cn/xwfbh/wsfbt/202311/t20231130_635181.shtml'
```

脚本只读，按网址去重。同一公报内的不同报告可以共用来源，分别填写独立标题、发布机构和从 1 开始的 PDF 文件页序号 `page`，不使用印刷页码。PDF 内容与核验时记录的 SHA-256 一致时返回 `pdf-match`。网页按正文长度、反诈词和标题或 `focus` 查找词进行初筛，命中返回 `text-match`。新来源、附件变更或内容不符返回 `review`，读取失败返回 `unavailable`。人工打开原文确认范围、定位和摘要，尤其注意年度统计及阶段性通报的口径差异。浏览器不支持跳页或文本定位时，按卡片提示在原文内查找。

录入时 `published` 用报告期末年，无明确报告期则用发布年。保持已有 `id` 不变以保留收藏。按精选顺序整理，更新 `updatedAt`，运行 `python -B -m unittest discover -s scripts`。报告目前由人工核验后更新，不随下方的论文自动发布流程变更。

## 日后切换人工审核

在仓库 Settings → Secrets and variables → Actions → Variables 设置仓库变量 `LIBRARY_MODE` 为 `review`，从下一次运行生效。设置为 `auto` 或删除变量恢复自动发布。其他非空值会让任务停止。

人工模式只推送到 `codex/library-review`。维护者打开[候选差异](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/compare/main...codex/library-review?expand=1)，核对相关性、日期、标签及链接，可补充 `summaryZh`、`summaryEn`、HTTPS `code`。只改索引文件，检查最终差异后通过 PR 合并到 main。建议使用 Create a merge commit。旧分支 `codex/library-arxiv` 仅为历史快照，无需合并。自动模式不会读取任何候选分支。

## 本地检查

Python 3.10 或以上，无第三方依赖。在仓库根目录运行以下命令。

```sh
python3 -B -m unittest discover -s scripts
python3 -B scripts/update_library.py --check
python3 -B scripts/update_library.py --dry-run
```

前两项离线，第三项联网预览但不写文件。临时错误最多重试两次。连续请求请间隔至少 3 秒，遵守 [arXiv API 使用条款](https://info.arxiv.org/help/api/tou.html)。`sync_library.sh` 专供 Actions 临时检出目录使用。
