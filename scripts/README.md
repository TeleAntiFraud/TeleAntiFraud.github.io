# 论文资料库维护

网站从 `main` 分支的 `assets/data/library.json` 读取已收录预印本。论文成果页由 `assets/js/data.js` 单独维护。采集程序只更新候选分支，**合并到 main 才会发布**。

## 每周审核

1. 打开 [定时任务](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/actions/workflows/library.yml) 中最新一次成功的 sync 运行。Summary 列出检索命中数，以及相对官网累计待增、待改和待删的论文。命中数包含已收录论文。
2. 打开[候选差异](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/compare/main...codex/library-arxiv)。没有差异时无需操作。有[进行中的审核](https://github.com/TeleAntiFraud/TeleAntiFraud.github.io/pulls?q=is%3Aopen+head%3Acodex%2Flibrary-arxiv)就沿用，否则由维护者点击 Create pull request，确认基准是 main、来源是 codex/library-arxiv。机器人无需创建或批准 PR 的权限。
3. 在候选分支核对 arXiv 原文、相关性、首次提交日期、标签。可以补充 `summaryZh`、`summaryEn` 与已验证的 HTTPS `code` 链接。元数据可能再次同步，人工导读和标签会保留。排除不相关论文时从 `papers` 删除该记录，并把不带版本后缀的 ID 加入顶层 `excludedIds` 数组，避免再次收录。不要在候选分支改其他文件。
4. 合并前核对最终 diff，尤其注意审核期间追加的条目。PR 的 validate 检查数据格式，语义与来源由人审核。也可在本地候选分支运行下方 --check。没有全部核对完就保持待审。只审批不合并不会发布。
5. 审核通过后合并。建议使用 Create a merge commit，若使用 squash，请在确认没有未合并的候选后删除旧候选分支，下次有更改时任务会自动创建它。待 Pages 更新后检查[中文资料库](https://teleantifraud.github.io/zh/library.html)和[英文资料库](https://teleantifraud.github.io/library.html)，按编号检索本批新增论文。

## 自动采集

[工作流](../.github/workflows/library.yml) 计划每天北京时间 07:23 在 GitHub 执行，调度可能延迟。不依赖个人电脑。也可以在 Actions 中选择 Review new arXiv papers → Run workflow → main。采集代码或工作流更新到 main 时自动试跑。

从 [arXiv API](https://info.arxiv.org/help/api/user-manual.html) 获取标题匹配的最新 100 条，按首次提交日期排序。宽泛的诈骗和钓鱼词还要匹配通信场景。自动筛选不能保证查全查准。按 arXiv ID 合并版本，自动收录的字段限于 ID、标题、首次提交日、作者、主题。网页“更新于”展示的是已合并索引中的更新时间，不是每天运行的时间。

即使没有打开的 PR，任务也会保留候选分支中超出本次检索范围的条目。无变化不会产生空提交。收集失败后可检查 Actions 日志再重跑。若候选分支出现其他文件、合并冲突或并发编辑，先人工处理分支差异，不要强制推送。候选分支与运行摘要对外公开，仅放适合公开的资料。

## 本地检查

Python 3.10 或以上，不需要第三方依赖。在仓库根目录执行以下命令。

```sh
python3 -B -m unittest discover -s scripts
python3 -B scripts/update_library.py --check
python3 -B scripts/update_library.py --dry-run
```

前两项离线。第三项发起一次联网预览，不写文件。临时错误最多重试两次。手动连续请求请间隔至少 3 秒，遵守 [arXiv API 使用条款](https://info.arxiv.org/help/api/tou.html)。去掉 --dry-run 会更新当前工作区的索引，建议在候选分支操作。`sync_library.sh` 专供 Actions 临时检出目录使用。
