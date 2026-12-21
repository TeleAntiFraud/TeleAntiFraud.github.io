window.TAF_SITE = {
  publications: [
    {
      title:
        "Can Agents Keep Up with Time? An Empirical Analysis of Temporal Adaptation After a Conversational Hiatus",
      shortTitle: "Can Agents Keep Up with Time?",
      topic: "agents",
      summaryZh: "研究用户隔一段时间回到对话后，智能体能否发现时间变化，并据此更新建议。",
      citation: {
        key: "su2026agentstimeempiricalanalysis",
        authors: "Hongguan Su and Ming Wang and Shun Zhang and Yifan Wang and Rong Yin and Zhiming Ma and Mengzheng Yang and Peng Chen",
        primaryClass: "cs.AI"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-11",
      summary:
        "A benchmark that tests whether agents revise their advice when a user resumes a conversation after a scheduled event has passed. The study finds that agents can recognize that an event date has passed and still recommend preparing for it.",
      image: "assets/img/session-rekindling.png",
      imageAlt: "Timeline contrasting outdated preparation advice with a clarifying response after a scheduled event has passed",
      links: {
        github: "https://github.com/Adoreu2/session-rekindling-benchmark",
        arxiv: "https://arxiv.org/abs/2611.17806",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "Beyond Risk Cues: A Mechanism-Level Benchmark and Verifiable Debate for Scam Video Detection on the Web",
      shortTitle: "MechScam & ScamCourt",
      topic: "video",
      featured: true,
      summaryZh: "从诈骗机制出发标注网络视频，通过可核验的证据和多方辩论判断视频是否涉及诈骗。",
      citation: {
        key: "wang2026riskcuesmechanismlevelbenchmark",
        authors: "Yifan Wang and Junyu Lu and Shun Zhang and Chaozhuo Li and Fanliang Bu and Rong Yin and Lingbin Bu and Changrong Min and Peng Chen",
        primaryClass: "cs.AI"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-11",
      summary:
        "A mechanism-level scam video benchmark with evidence-grounded annotations, paired with a debate framework that verifies citations to distinguish scams from similar benign content.",
      image: "assets/img/mechscam.jpg",
      imageAlt: "MechScam benchmark construction overview",
      links: {
        github: "https://github.com/SuperYFan/MechScam",
        arxiv: "https://arxiv.org/abs/2611.06110",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "FRAUDSkill: Structured Frozen-Weight Skill Optimization for Audio Anti-Fraud Detection",
      shortTitle: "FRAUDSkill",
      topic: "audio",
      summaryZh: "冻结模型权重，在验证集上优化技能、路由与决策规则，提升语音诈骗检测能力。",
      citation: {
        key: "hu2026fraudskillstructuredfrozenweightskill",
        authors: "Chengxian Hu and Zhiming Ma and Mingjun Pan and Yifan Wang and Shun Zhang and Qifan Wang and Zhilei Zhao and Yijin Zhou and Yuxi Zhao and Huiyuan Liu and Peidong Wang and Peng Chen",
        primaryClass: "cs.SD"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-09",
      summary:
        "A frozen-weight audio anti-fraud framework that optimizes external skill programs, route policies, and decision rules, with structured output control and validation-guided multi-path inference.",
      image: "assets/img/fraudskill.png",
      imageAlt: "FRAUDSkill optimization and inference framework",
      links: {
        github: "",
        code: "https://anonymous.4open.science/r/FRAUDSKILL-114514",
        arxiv: "https://arxiv.org/abs/2609.18766",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "TeleAntiFraud 2.0: A Refreshable, Profile-Grounded, and Audio-Based Benchmark for Telecom Fraud Detection",
      shortTitle: "TeleAntiFraud 2.0",
      topic: "audio",
      featured: true,
      summaryZh: "利用用户画像构建诈骗与易混淆的正常对话，按月更新语音评测集，检验模型应对新型骗局的能力。",
      citation: {
        key: "liu2026teleantifraud20refreshableprofilegrounded",
        authors: "Huiyuan Liu and Zhiming Ma and Yanxing Liu and Shun Zhang and Qifan Wang and Di Liu and Yifan Wang and Yuyang Deng and Haoyang Meng and Yijin Zhou and Yuxi Zhao and Chengxian Hu and Peidong Wang and Peng Chen",
        primaryClass: "cs.SD"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-09",
      summary:
        "A refreshable audio benchmark built from profile-grounded fraud and near-domain benign dialogues, using mixed-tree generation and monthly frozen evaluation sets to assess telecom fraud detection.",
      image: "assets/img/teleantifraud-2.png",
      imageAlt: "TeleAntiFraud 2.0 generation and evaluation framework",
      links: {
        github: "https://github.com/muqovo/TeleAntiFraud-2.0",
        arxiv: "https://arxiv.org/abs/2609.18748",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "RiskChainBench: A Benchmark for Obfuscated Platform Message Restoration and Evidence-Grounded Web Investigation",
      shortTitle: "RiskChainBench",
      topic: "web",
      summaryZh: "评测模型能否还原经过混淆的平台消息，再根据网页证据完成风险调查。",
      citation: {
        key: "liu2026riskchainbenchbenchmarkobfuscatedplatform",
        authors: "ZhuoXin Liu and Zhiming Ma and Ying Zhang and Mengzheng Yang and Yifan Wang and Zhengqi Huang and Yanhan Zhou and Zekun Lin and Jun Zhang and Shun Zhang and Yue Chen and Qiao Zhao and Peng Chen",
        primaryClass: "cs.CL"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-09",
      summary:
        "A two-stage benchmark linking obfuscated message restoration to evidence-grounded web investigation, with separate task scoring and a frozen entry gate for end-to-end evaluation.",
      image: "assets/img/riskchainbench.png",
      imageAlt: "RiskChainBench restoration and web investigation overview",
      links: {
        github: "https://github.com/mattheliu/riskchainbench",
        arxiv: "https://arxiv.org/abs/2609.16900",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "FraudSMSWalker: Benchmarking Agentic Large Language Models for SMS-to-Webpage Fraud Detection",
      shortTitle: "FraudSMSWalker",
      topic: "web",
      featured: true,
      summaryZh: "跟踪短信中的链接，结合落地页识别诈骗，评测智能体在中英文场景下的表现。",
      citation: {
        key: "zhou2026fraudsmswalkerbenchmarkingagenticlarge",
        authors: "Y. H. Zhou and Z. M. Ma and Y. J. Zhou and Y. T. Li and H. X. Xiang and Y. M. Cheng and T. L. Chen and K. J. Zhang and Z. H. Nan and J. H. Ni and Z. Wu and Q. Y. Pan and S. Zhang and S. Cheng and M. Y. Luo",
        primaryClass: "cs.CL"
      },
      venue: "arXiv 2026",
      status: "Preprint",
      year: "2026",
      sortDate: "2026-06",
      summary:
        "A bilingual SMS-to-webpage fraud benchmark that masks URL and domain cues to evaluate whether web agents make accurate, evidence-grounded judgments across fraudulent and hard benign service scenarios.",
      image: "assets/img/fraudsmswalker.png",
      imageAlt: "FraudSMSWalker benchmark and browser-agent evaluation overview",
      links: {
        github: "",
        code: "https://anonymous.4open.science/w/FraudMessageWalker-Bench",
        arxiv: "https://arxiv.org/abs/2606.16659",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "SAFE-QAQ: End-to-End Slow-Thinking Audio-Text Fraud Detection via Reinforcement Learning",
      shortTitle: "SAFE-QAQ",
      topic: "audio",
      summaryZh: "通过强化学习让模型结合语音和文本逐步推理，端到端识别电信诈骗。",
      citation: {
        key: "wang2026safeqaqendtoendslowthinkingaudiotext",
        authors: "Peidong Wang and Zhiming Ma and Xin Dai and Yongkang Liu and Shi Feng and Xiaocui Yang and Wenxing Hu and Zhihao Wang and Mingjun Pan and Li Yuan and Daling Wang",
        primaryClass: "cs.SD"
      },
      venue: "ACL 2026 Main",
      status: "Accepted",
      year: "2026",
      sortDate: "2026-04",
      summary:
        "An end-to-end framework for audio-text fraud detection with reinforcement learning, building on the TeleAntiFraud public dataset and released model resources.",
      image: "assets/img/safeqaq-intro.png",
      imageAlt: "SAFE-QAQ pipeline overview",
      links: {
        github: "https://github.com/Control-derek/SAFE-QAQ",
        arxiv: "https://arxiv.org/abs/2601.01392",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "A Systematic Analysis of the Impact of Persona Steering on LLM Capabilities",
      shortTitle: "Persona Steering",
      topic: "agents",
      featured: true,
      summaryZh: "分析不同角色设定对大语言模型能力的影响，并根据任务动态选择角色。",
      citation: {
        key: "chen2026systematicanalysisimpactpersona",
        authors: "Jiaqi Chen and Ming Wang and Tingna Xie and Shi Feng and Yongkang Liu",
        primaryClass: "cs.CL"
      },
      venue: "CogSci 2026",
      status: "Accepted",
      year: "2026",
      sortDate: "2026-04",
      summary:
        "A systematic study of how persona steering changes underlying LLM capabilities across cognitive benchmarks, together with a dynamic persona routing strategy for query-adaptive control.",
      image: "assets/img/persona-steering.png",
      imageAlt: "Persona Steering paper figure",
      links: {
        github: "",
        arxiv: "https://arxiv.org/abs/2604.11048",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "TeleAntiFraud-28k: An Audio-Text Slow-Thinking Dataset for Telecom Fraud Detection",
      shortTitle: "TeleAntiFraud-28k",
      topic: "audio",
      summaryZh: "面向电信诈骗分析的开源语音与文本数据集，同时提供评测资源和监督微调模型。",
      citation: {
        key: "ma2025teleantifraud28kaudiotextslowthinkingdataset",
        authors: "Zhiming Ma and Peidong Wang and Minhua Huang and Jingpeng Wang and Kai Wu and Xiangzhao Lv and Yachun Pang and Yin Yang and Wenjie Tang and Yuchen Kang",
        primaryClass: "cs.CL"
      },
      venue: "ACM MM 2025",
      status: "Accepted",
      year: "2025",
      sortDate: "2025-06",
      summary:
        "The first open-source audio-text slow-thinking dataset designed for telecom fraud analysis, with public dataset release, benchmark resources, and an SFT model.",
      image: "assets/img/teleantifraud-framework.png",
      imageAlt: "TeleAntiFraud framework overview",
      links: {
        github: "https://github.com/JimmyMa99/TeleAntiFraud",
        arxiv: "https://arxiv.org/abs/2503.24115",
        hfModel: "https://huggingface.co/JimmyMa99/AntiFraud-SFT",
        hfDataset: "https://huggingface.co/datasets/JimmyMa99/TeleAntiFraud"
      }
    },
    {
      title:
        "Fraud-R1: A Multi-Round Benchmark for Assessing the Robustness of LLM Against Augmented Fraud and Phishing Inducements",
      shortTitle: "Fraud-R1",
      topic: "agents",
      summaryZh: "通过多轮对话测试大语言模型应对诈骗和钓鱼诱导的能力。",
      citation: {
        key: "yang2025fraudr1multiroundbenchmark",
        authors: "Shu Yang and Shenzhe Zhu and Zeyu Wu and Keyu Wang and Junchi Yao and Junchao Wu and Lijie Hu and Mengdi Li and Derek F. Wong and Di Wang",
        primaryClass: "cs.CL"
      },
      venue: "Findings of ACL 2025",
      status: "Accepted",
      year: "2025",
      sortDate: "2025-04",
      summary:
        "A multi-round benchmark designed to evaluate how large language models respond to augmented fraud and phishing inducements across more realistic attack settings.",
      image: "assets/img/fraud-r1.png",
      imageAlt: "Fraud-R1 paper figure",
      links: {
        github: "https://github.com/kaustpradalab/Fraud-R1",
        arxiv: "https://arxiv.org/abs/2502.12904",
        hfModel: "",
        hfDataset: ""
      }
    },
    {
      title:
        "AnnaAgent: Dynamic Evolution Agent System with Multi-Session Memory for Realistic Seeker Simulation",
      shortTitle: "AnnaAgent",
      topic: "agents",
      summaryZh: "利用跨会话记忆和动态演化机制，模拟在多次对话中持续变化的求助者。",
      citation: {
        key: "wang2025annaagentdynamicevolutionagent",
        doi: "https://doi.org/10.18653/v1/2025.findings-acl.1192",
        authors: "Ming Wang and Peidong Wang and Lin Wu and Xiaocui Yang and Daling Wang and Shi Feng and Yuxin Chen and Bixuan Wang and Yifei Zhang",
        primaryClass: "cs.CL"
      },
      venue: "Findings of ACL 2025",
      status: "Accepted",
      year: "2025",
      sortDate: "2025-03",
      summary:
        "An agent system with dynamic evolution and multi-session memory for realistic seeker simulation, expanding the community's public resources around fraud-related human-agent interaction research.",
      image: "assets/img/annaagent.png",
      imageAlt: "AnnaAgent paper figure",
      links: {
        github: "https://github.com/sci-m-wang/AnnaAgent",
        arxiv: "https://arxiv.org/abs/2506.00551",
        hfModel: "",
        hfDataset: ""
      }
    }
  ],
  members: [
    {
      name: "Jason Zhang",
      role: "Community Initiator",
      handle: "@topDreamer",
      url: "https://github.com/topDreamer",
      avatar: "assets/img/members/topDreamer.png"
    },
    {
      name: "Ma Jimmy",
      role: "Community Initiator",
      handle: "@JimmyMa99",
      url: "https://github.com/JimmyMa99",
      avatar: "assets/img/members/JimmyMa99.png"
    },
    {
      name: "Yifan Wang",
      role: "Community Administrator",
      handle: "@SuperYFan",
      url: "https://github.com/SuperYFan",
      avatar: "assets/img/members/SuperYFan.png"
    },
    {
      name: "Hemappsuc",
      role: "Community Administrator",
      handle: "@Hemappsuc",
      url: "https://github.com/Hemappsuc",
      avatar: "assets/img/members/Hemappsuc.png"
    },
    {
      name: "charles不吃素",
      role: "Community Administrator",
      handle: "@charlesbcs",
      url: "https://github.com/charlesbcs",
      avatar: "assets/img/members/charlesbcs.png"
    },
    {
      name: "beiduofenYmz",
      role: "Community Administrator",
      handle: "@beiduofenYmz",
      url: "https://github.com/beiduofenYmz",
      avatar: "assets/img/members/beiduofenYmz.png"
    },
    {
      name: "sci-m-wang",
      role: "Research Contributor",
      handle: "@sci-m-wang",
      url: "https://github.com/sci-m-wang",
      avatar: "assets/img/members/sci-m-wang.png"
    },
    {
      name: "JOKER",
      role: "Research Contributor",
      handle: "@DUT-lujunyu",
      url: "https://github.com/DUT-lujunyu",
      avatar: "assets/img/members/DUT-lujunyu.png"
    },
    {
      name: "Control-derek",
      role: "Research Contributor",
      handle: "@Control-derek",
      url: "https://github.com/Control-derek",
      avatar: "assets/img/members/Control-derek.png"
    },
    {
      name: "Yijin Zhou",
      role: "Research Contributor",
      handle: "@nev8rz",
      url: "https://github.com/nev8rz",
      avatar: "assets/img/members/nev8rz.png"
    },
    {
      name: "YuXi Zhao",
      role: "Research Contributor",
      handle: "@chip-munkey",
      url: "https://github.com/chip-munkey",
      avatar: "assets/img/members/chip-munkey.png"
    },
    {
      name: "huhu389",
      role: "Research Contributor",
      handle: "@huhu389",
      url: "https://github.com/huhu389",
      avatar: "assets/img/members/huhu389.png"
    },
    {
      name: "muqovo",
      role: "Research Contributor",
      handle: "@muqovo",
      url: "https://github.com/muqovo",
      avatar: "assets/img/members/muqovo.png"
    },
    {
      name: "xiaoluo333",
      role: "Research Contributor",
      handle: "@xiaoluo333",
      url: "https://github.com/xiaoluo333",
      avatar: "assets/img/members/xiaoluo333.png"
    },
    {
      name: "chouoftears",
      role: "Research Contributor",
      handle: "@chouoftears",
      url: "https://github.com/chouoftears",
      avatar: "assets/img/members/chouoftears.png"
    },
    {
      name: "ATang0729",
      role: "Research Contributor",
      handle: "@ATang0729",
      url: "https://github.com/ATang0729",
      avatar: "assets/img/members/ATang0729.png"
    }
  ],
  // Reported totals include partners outside the featured university list.
  partnerTotals: { companies: "30+", schools: "10+" },
  partners: [
    {
      slug: "ppsuc",
      name: "People's Public Security University of China",
      category: "school",
      type: "Academic Partner",
      url: "https://en.ppsuc.edu.cn/",
      logo: "assets/img/ppsuc-logo-optimized.jpg",
      logoText: "PPSUC"
    },
    {
      slug: "neu",
      name: "Northeastern University",
      category: "school",
      type: "Academic Partner",
      url: "https://www.neu.edu.cn/",
      logo: "assets/img/neu-logo.jpg",
      logoText: "NEU"
    },
    {
      slug: "buaa",
      name: "Beihang University",
      category: "school",
      type: "Academic Partner",
      url: "https://www.buaa.edu.cn/",
      logo: "assets/img/buaa-logo.jpg",
      logoText: "BUAA"
    },
    {
      slug: "dlut",
      name: "Dalian University of Technology",
      category: "school",
      type: "Academic Partner",
      url: "https://www.dlut.edu.cn/",
      logo: "assets/img/dlut-logo.png",
      logoText: "DUT"
    },
    {
      slug: "pku",
      name: "Peking University",
      category: "school",
      type: "Academic Partner",
      url: "https://www.pku.edu.cn/",
      logo: "assets/img/pku-icon.png",
      logoText: "PKU"
    },
    {
      slug: "tsinghua",
      name: "Tsinghua University",
      category: "school",
      type: "Academic Partner",
      url: "https://www.tsinghua.edu.cn/",
      logo: "assets/img/tsinghua-logo.svg",
      logoText: "THU"
    },
    {
      slug: "bupt",
      name: "Beijing University of Posts and Telecommunications",
      category: "school",
      type: "Academic Partner",
      url: "https://www.bupt.edu.cn/",
      logo: "assets/img/bupt-logo.png",
      logoText: "BUPT"
    },
    {
      slug: "huashunxinan",
      name: "Huashun Xin'an",
      category: "company",
      type: "Industry Partner",
      url: "https://www.huashunxinan.net/",
      logo: "assets/img/huashunxinan-logo-20260420.png",
      logoText: "HSXA"
    },
    {
      slug: "scut",
      name: "South China University of Technology",
      category: "school",
      type: "Academic Partner",
      url: "https://www.scut.edu.cn/",
      logo: "assets/img/scut-logo-20260420.png",
      logoText: "SCUT"
    }
  ]
};
