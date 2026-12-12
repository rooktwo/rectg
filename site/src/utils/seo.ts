import type { CategoryGroup } from './data';

const intros: Record<string, string> = {
  新闻快讯: '浏览科技快讯、国际报道和 RSS 新闻摘要。查具体事件时，可以直接搜媒体名。',
  数码科技: '查找手机系统更新、数码产品体验和 AI 工具动态，按设备或应用名称筛选。',
  开发运维: '从 GitHub 热门项目到 Linux 更新提醒，按编程语言、项目名或系统名查找开发资讯。',
  信息安全: '查找网络安全研究、事件响应笔记和 Telegram 使用技巧，留意频道使用的语言。',
  软件工具: '查找 Telegram 客户端更新、应用限免和软件发布记录，按应用名称区分不同版本。',
  网盘资源: '按网盘服务或工具名称查找资源索引、云盘使用交流和脚本更新。',
  影视剧集: '按片名查找剧集更新、字幕发布和影迷讨论入口。繁体片名也值得一试。',
  音乐音频: '从播客、个人歌单到古典音乐分享，按节目名或音乐类型找想听的内容。',
  动漫次元: '查找怀旧动画、插画壁纸和漫画阅读工具，也可按作品名搜索。',
  游戏娱乐: '查看 PC 和主机游戏消息、商店折扣与限免提醒，按平台名称缩小范围。',
  科学上网: '查找网络工具的更新公告与使用说明，先核对客户端名称和适用平台。',
  加密货币: '按媒体或作者名称查找区块链研究、行业报道和个人评论。',
  学习阅读: '按兴趣查找天文科普、自然影像、读书会和博客文章更新。',
  创意设计: '浏览界面设计、产品构想和创作者的个人记录，按作者或工具名称查找。',
  社媒搬运: '集中查看微博热搜、社交平台动态和时事评论。引用内容时请核对原帖。',
  生活消费: '查找远程招聘、日常随笔、摄影分享和生活提醒，按主题词或作者名字搜索。',
  地区社群: '按地名查找本地交流入口和天气提醒，先看简介确认覆盖地区。',
  闲聊交友: '按喜好浏览匿名投稿、日常段子、宠物趣图和 Telegram 贴纸。',
  综合其他: '查找 Telegram 官方公告、机器人接口更新和多语言使用技巧，按产品名称搜索。',
};

export function homeMeta(total: number, topics: number) {
  return {
    title: 'Telegram 中文频道导航与搜索 | RecTG',
    intro: `按 ${topics} 个主题浏览 ${total} 个 Telegram 资源，也可用名称、拼音或 @用户名搜索。`,
    description: `在 RecTG 查找 Telegram 频道和社群入口。按 ${topics} 个主题浏览 ${total} 个资源，支持按名称、拼音、简介和 t.me 链接搜索，查看频道简介和订阅人数。`,
  };
}

export function categoryMeta({ meta, items }: CategoryGroup) {
  const kind = [...new Set(items.map(item => item.typeName))].join('与');
  const intro = intros[meta.name] || `按名称或简介查找与${meta.name}有关的 Telegram 资源。`;
  return {
    title: `${meta.name} Telegram ${kind} | RecTG`,
    intro,
    description: `${intro}这里收录了 ${items.length} 个${meta.name}相关${kind}，可查看简介、人数和 Telegram 入口。`,
  };
}

