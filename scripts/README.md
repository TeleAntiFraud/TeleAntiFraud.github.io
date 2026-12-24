# 论文资料库维护

[同步任务](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/actions/workflows/library.yml) 默认自动筛选并发布。每天北京时间 07:23 在 GitHub 运行，可能有调度延迟，无需开启本机。采集脚本、测试或工作流推送到 main 时也会运行。需要补跑时选择 Sync arXiv papers → Run workflow → main。

## 收录规则与发布

1. 从 [arXiv API](https://info.arxiv.org/help/api/user-manual.html) 按首次提交日期检索标题匹配的最新 100 条。标题直接命中电话、短信诈骗等主题可收录。宽泛的诈骗和钓鱼词还要求标题或摘要出现通信场景。规则见 [update_library.py](update_library.py) 的 DIRECT、TERMS 和 CHANNEL。
2. 过滤带有撤稿标记的候选与排除名单中的编号，按不含版本号的 arXiv ID 去重。新记录仅收录编号、标题、作者、首次提交日期和主题。已收录记录只同步标题、作者和日期，保留原有导读、分类和代码链接。自动筛选可能漏收或误收，不评估论文质量，也不会自动删除历史记录。
3. 校验格式并对比正式库，只允许本次通过筛选的记录和字段变化。失败时停止推送，无变化时不产生提交。只有 `assets/data/library.json` 会被机器人推送至 main。论文成果页的数据单独维护。
4. 工作流检查[在线索引](https://teleantifraud.github.io/assets/data/library.json)，如有差异就[请求 Pages 构建](https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build)并等待文件一致。发布失败时检查 Actions 日志并重新运行，即使没有新增也会复查同步。若 main 有并发更新，重新运行最新 main，勿强推。

运行摘要列出命中数、收录总数及本次变动，可按编号检查[中文资料库](https://teleantifraud.github.io/zh/library.html)和[英文资料库](https://teleantifraud.github.io/library.html)。网页的更新日期只在索引变化时刷新。发现误收或后续撤稿时，在 main 的索引中移除对应记录，同时把不带版本号的编号加入顶层 `excludedIds` 数组，避免下次收回。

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
