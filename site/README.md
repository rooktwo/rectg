# rectg 网站

基于 Astro 的静态目录。数据从仓库根目录的 `README.md` 生成，不需要后端服务。

资料源为 PostgreSQL 的 `tg_profiles` 表。按 `crawler/README.md` 配置 `RECTG_DATABASE_URL` 并完成采集后，在仓库根目录执行：

```sh
python3 -m pip install -r crawler/requirements.txt
python3 -m crawler export
cd site
npm run build
npm run check
```

生成器只导出已收录、未拉黑且状态为 `available` 的频道、群组和机器人，按现有关键词规则生成主题分类和短简介。空结果默认不覆盖 README，导出成功后才原子替换文件。构建同步更新 `public/data.json`、`sitemap.xml` 和 `llms.txt`；构建本身不连接数据库，采集不自动发布网站。

## 精选资源增量更新

网站目录也接受经公开内容抽查后的人工增量收录。筛选记录保存在根目录 `reviews/`：`included` 已加入 README，`pending` 仅待复核，`excluded` 为本批明确不加入的资源。2026-10-02 三轮合计收录 26 个频道，保留 16 个待复核项，并排除 `lanmaoshare` 和 `fanyi_bot`。第三轮从全库 6,074 个用户名的公开页筛查中加入 5 个经用户确认的候选；全库筛查中的另外 12 个暂缓项未加入网站。这些记录不是处理器的模型审核结果，也不修改数据库业务名单。

按公开内容判断主要用途。专门推荐其他 Telegram 频道、群组或机器人，或提供这些资源的目录、排行和搜索服务，记为 `excluded`，原因标为 `directory_scope_overlap`。分享书影音、推荐软件、发布自家机器人更新的资源按各自主题收录。

普通频道按最近一次公开发帖或可核实的内容更新日期判断。超过 90 天没有更新、明确停运或已经迁移的旧频道移出目录。附带读者群或投稿联系方式的资讯频道仍按此规则处理。建群、换头像、置顶和所有者不活跃提醒单独记录。收录群组或功能机器人入口时，沿链接核实目标身份与成员信息或启动页，并在简介中写明入口用途。邀请页缺少群名和成员信息，或需要登录其他网站才能看到目标时，记为待复核。

频道实际刊登广告、发布返佣链接、招揽下单，或传播成人内容及其入口时移出目录，复核记录注明所依据的帖子或公开页面。正常资讯频道可以保留商务联系方式。审核折扣、返现或敏感话题的报道时，核对原文、链接去向和上下文。单独的 NSFW 提醒不构成成人内容证据，具体媒体有疑点且无法辨明的条目暂下架待复核。

人工维护后直接运行 `npm run build` 和 `npm run check`，由 README 统一生成网站数据、分类页、详情页和站点地图。数据库的 `is_listed` 是基础规则结果，不代表正文审核通过；全量 `crawler export` 不读取人工筛选记录，会覆盖精选目录。需要重新导出时先使用 `--output` 输出到单独文件，对照 `reviews/` 和当前 README 审查差异，再合并，避免重新加入已排除或待复核的资源。人数沿用采集时记录或公开页近似显示值，具体来源见筛选记录，不表示实时人数。

```sh
cd site
npm ci
npm run dev
```

开发地址以终端输出为准，默认是 `http://localhost:4321`。

## 构建与检查

```sh
npm run build
npm run check
npm run preview
```

`check` 检查资源唯一性、站点地图、结构化数据和样式约定，需要先完成构建。

## Cloudflare 部署

使用 Cloudflare Workers Static Assets，配置文件为 `site/wrangler.jsonc`，静态目录为 `dist`，不存在的路径返回自定义 404 页面。无需 Astro 服务端适配器或数据库连接。

`public/_headers` 为 `/_astro/` 下带内容哈希的构建资源设置一年浏览器缓存；HTML、目录数据与 Service Worker 沿用每次校验的默认策略。离线时优先读取当前页面缓存，未缓存的导航回退首页；数据请求不会回退到 HTML。

在 Workers Builds 中连接 `rooktwo/rectg` 的 `main` 分支，根目录设置为 `site`，构建命令为 `npm run build && npm run check`，部署命令为 `npx wrangler deploy`，构建变量 `NODE_VERSION=22.19.0`。两个正式域名由 Wrangler 的 `routes` 管理；正式网址保持 `https://www.rectg.com`。Cloudflare Redirect Rules 中的 `rectg apex to www` 规则将裸域名永久跳转到 www，并保留路径和查询参数。

访问量与页面性能由 Cloudflare Web Analytics 汇总。公开的站点标识不能用于读取数据。RecTG 的自定义统计使用独立的 Workers Analytics Engine 数据集 `rectg_clicks_v1`。前端直接打开 Telegram，不等待统计响应。浏览器开启 GPC 或 DNT 时跳过新增上报。资源编号由公开目录校验，搜索词、外链、邀请令牌、用户标识及 IP 不写入事件。

- `POST /_rec/event` 只接收白名单内的动作、入口和目录编号。一次页面加载最多发送 24 条，2 秒内相同事件去重，失败暂停 60 秒。服务端按 Cloudflare 节点每分钟约 30 条限流，不提供跨节点精确封顶。
- `view` 代表首页精选列表、分类或详情浏览，`details` 代表点击资源标题，`open` 代表打开 Telegram，`copy` 代表复制成功。事件数会受抽样、隐私设置和限流影响，无法等同于实际加入人数或独立访客。统计与自然推荐无关。
- `POST /_rec/report` 只接受 Oracle 签名，固定查询近 31 天的按日汇总（UTC+7），不支持外部 SQL。诊断行 `probe` 在业务报表中排除。私钥只放在 Oracle，不能写入仓库或构建变量。Analytics Engine 保留约三个月。
- 读写前检查 Cloudflare Analytics Engine 官方定价说明，仅在仍标明暂不收费且免费额度符合预期时继续。成功判断在当前实例缓存 10 分钟，失败暂停 1 分钟后允许重查。文档改版或不可用也会暂停采集。此检查不能替代账单控制，不能识别套餐变更。
- 继续使用 Workers Free。关闭新增写入可将 `wrangler.jsonc` 中的 `EVENTS_ENABLED` 改为 `"0"` 并部署，同时停止前端初始化可去除统计请求。该开关不改变账号套餐。站点静态文件优先直出，免费请求限额由账号共享。

## 界面与交互

- 首页和分类页共用 `Directory.astro`；卡片的静态渲染和动态更新共用 `Card.astro` 模板。左侧目录列出全部分类和收录数量，手机端点「目录」从左侧展开。
- 卡片上的人数是采集时的记录，点人数可查看采集日期与审核状态。卡片、详情页和同类推荐按需从 unavatar.io 加载公开 Telegram 用户名对应的头像。邀请链接不外发，暂无头像或加载失败时显示名称首字。
- 搜索支持名称、简介、主题、拼音和 Telegram 地址。在分类页搜索当前分类，可切换到全站搜索。
- 分类、搜索词、资源类型和排序写入网址，支持刷新、分享以及浏览器前进和后退。
- 频道默认以卡片展示，桌面端可切换到列表，手机端可切换到紧凑列表。视图偏好、主题和收藏保存在 `localStorage`；收藏只在当前浏览器有效。
- 每次展示 24 条结果，按需加载更多。进入详情后返回，恢复筛选条件、已加载数量和浏览位置。
- 按 `/` 或 `⌘/Ctrl + K` 聚焦搜索，按 Esc 清空搜索或关闭分类菜单。
- 样式集中在 `src/styles/style.css`，主题颜色使用同一组 CSS 变量。

本地回归重点：桌面与 320px / 390px 手机布局、主题切换、搜索无结果恢复、收藏 / 取消收藏、复制、加载更多、详情返回和键盘操作。

## 维护状态

Oracle 的增量维护保留人工分类和简介，以 README 为发布基准；`public/maintenance.json` 补充每个资源的人数采集时间和内容待复核状态。人数日期统一按越南时间显示；机器人使用月活标签。`reviewPending=false` 仅表示本次文本样本通过，不代表媒体画面及所有历史已审核。不要使用全库 `crawler export` 替代增量发布。
