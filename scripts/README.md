# 资料库论文更新

网页读取 `assets/data/library.json`，访问者无需直接连接 arXiv。新条目属于外部预印本索引，与社区成果分开。

## 本地更新

在仓库根目录使用 Python 3.10 或以上版本，无需安装依赖。

```sh
python3 -B -m unittest discover -s scripts
python3 -B scripts/update_library.py --dry-run
python3 -B scripts/update_library.py
```

第一条命令只运行离线测试。第二条联网预览条目数量，第三条才会更新文件。每次联网运行只请求一次。手动连续运行请间隔至少 3 秒，遵守 [arXiv API 使用条款](https://info.arxiv.org/help/api/tou.html)。

脚本从 [arXiv API](https://info.arxiv.org/help/api/user-manual.html) 获取标题匹配的最新 100 条预印本，按首次提交日期排序。对一般诈骗和钓鱼关键词，另查标题或摘要中的电话、短信、即时通信等线索。筛选可能漏收或误收，主题标签也需要复核。只保存 ID、标题、作者、首次提交日和主题。版本更新沿用原 ID，保留已有主题、双语导读及代码链接。网络错误、响应解析失败、无匹配或无变动时保留原文件。

## 每日审核

将工作流和数据合入默认分支后，在仓库 Settings → Actions → General 中允许 GitHub Actions 创建拉取请求。组织策略也需允许工作流申请 `contents: write`、`pull-requests: write` 并使用工作流里的两个固定版本 Action。无需另配个人令牌。

工作流按北京时间每天 07:23 调度，也可在默认分支选择 Actions → Review new arXiv papers → Run workflow。调度可能延迟。有变化时，机器人在 `codex/library-arxiv` 分支创建或更新同一份草稿 PR，带上之前尚未合并的候选条目。审核每篇原文和相关性，按需补充导读与代码，再合并发布。机器人分支只用于资料库更新，避免在其中加入其他改动。

若需阻止误收条目再次出现，审核时从 `papers` 删除该条，并把不含版本后缀的 ID 放入 JSON 顶层的 `excludedIds` 数组，随 PR 合并。排除列表只阻止新增，既有条目需手动移除。
