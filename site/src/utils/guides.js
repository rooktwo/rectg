// Keep the articles useful even when a sample is awaiting review or leaves the catalog.
const topics = [
  {
    slug: 'open-source',
    label: '开源项目与开发资讯',
    title: '如何用 Telegram 跟踪开源项目、开发资讯和 Linux 更新',
    intro: '想发现新项目时，社区动态最有用。准备把一个项目用到工作里，就要回到仓库核对维护情况。下面按这两个阶段和后续更新整理信息源。',
    sections: [
      {
        heading: '先从中文社区找项目',
        text: '用要解决的问题搜索，比只搜编程语言更容易缩小范围。例如想给博客加搜索功能，可以分别试试“全文检索”和“静态搜索”。找到候选项目后，记下仓库地址和最近一次发布的版本。',
        examples: [['oschina001', '开源社区活动、项目介绍和发布消息。']],
      },
      {
        heading: '把教程和项目现状对起来',
        text: '从技术文章找到项目后，先看文章日期，再回到 GitHub 仓库读 README、许可证和发布记录。如果教程中的参数已经变了，可以按文章里的版本号查看当时的文档。',
        examples: [['cndevdaily', '适合浏览开发者文章，按编程语言找使用案例。'], ['cnbeta_com', '补充阅读技术新闻和产品背景。']],
      },
      {
        heading: '只跟踪自己在用的软件包',
        text: '上游发布新版本和发行版提供新包往往有时间差。使用 Arch Linux 时，先查完整包名和所属仓库，再看本机版本。遇到涉及手动迁移的升级，以发行版公告和项目文档为准。',
        examples: [['archlinuxcn_updates', '可按包名检索 Arch Linux 官方仓库和中文社区仓库的更新。']],
      },
    ],
  },
  {
    slug: 'remote-work',
    label: '远程工作与面试',
    title: '在 Telegram 找远程工作，如何筛选岗位、准备技术面试',
    intro: '职位写着 Remote，仍可能限制工作地点和在线时间。把岗位要求、面试经验和雇佣条件分开看，可以减少无效投递。',
    sections: [
      {
        heading: '先确认能否在所在地工作',
        text: '看到岗位后，回到公司官网查岗位编号和发布日期。记录允许的地区、时区、每天需要重叠的工作时间和沟通语言。如果只写“远程优先”，先问清是否需要定期到办公室。',
        examples: [['remote_job_cn', '了解远程工作方式和常见问题，具体职位以招聘方发布的信息为准。']],
      },
      {
        heading: '按岗位和年份查面试经验',
        text: '搜索时组合公司名、岗位和年份，例如“后端 系统设计”加上年份。把不同候选人的经历整理成面试轮次、常考能力和项目追问三列。同一家公司的不同团队也可能采用不同流程。',
        examples: [['usinterview', '以北美科技公司的技术面试题和求职经历为主。']],
      },
      {
        heading: '投递前核对合作条件',
        text: '对照书面岗位说明，确认签约主体、报酬币种、结算周期、试用期和设备安排。通过公司官网公布的联系方式确认招聘方身份。遇到要求先转账才能面试的情况，先停止操作。',
        examples: [['laborpower', '阅读中文劳动和求职案例，了解入职前常见的争议点。']],
      },
    ],
  },
  {
    slug: 'app-deals',
    label: '应用限免与软件工具',
    title: 'Telegram 软件工具频道怎么选？从 App Store 限免到效率工具',
    intro: '找应用优惠、查工具名称、学习使用方法，适合看的频道不一样。下面用三个常见需求说明怎么筛选。',
    sections: [
      {
        heading: '找 App Store 限免和降价',
        text: '先按应用的中英文名搜历史记录，看看这次优惠涉及哪个版本。打开自己所在地区的商店，核对开发者、价格和内购项目。下载免费、订阅试用和永久解锁是三种不同的情况。',
        examples: [['app_store', '查询苹果应用推荐、限免与价格变化。']],
      },
      {
        heading: '查电脑或电视上的软件',
        text: '记下设备型号、系统版本和软件的完整名称。同名应用可能出自不同开发者，先通过清单确认名称，再到开发者网站或设备自带商店核对兼容性和安装来源。',
        examples: [['haoruanfenxianglist', '按名称查找电脑和电视应用的清单。']],
      },
      {
        heading: '挑选适合自己的笔记工具',
        text: '用同一篇文章试三件事，保存原文链接、用关键词找回笔记、导出成通用文件。经常跨设备使用时，再比较离线访问和同步限制。比起一次迁移全部资料，先试一周更容易看出问题。',
        examples: [['pkm_channel', '查看笔记工具、个人知识管理和学习方法的实际用法。']],
      },
    ],
  },
];

export const guidePath = slug => `/guides/${slug}/`;

export function buildGuides(items) {
  const reviewed = new Map(items.filter(item => item.reviewPending === false).map(item => [item.id, item]));
  return topics.map(({ sections, ...topic }) => ({
    ...topic,
    sections: sections.map(({ examples, ...section }) => ({
      ...section,
      links: examples.flatMap(([id, note]) => {
        const item = reviewed.get(id);
        return item ? [{ item, note }] : [];
      }),
    })),
  }));
}
