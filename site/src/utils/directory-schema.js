// Shared by static rendering and category changes in the directory.
export function directorySchema(site, section, seo, items) {
  const root = site + '/';
  const url = section ? root + 'category/' + encodeURIComponent(section.id) + '/' : root;
  const context = 'https://schema.org';
  const website = root + '#website';
  const listId = url + '#items';
  const breadcrumbs = {
    '@context': context, '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首页', item: root },
      { '@type': 'ListItem', position: 2, name: section?.name, item: url },
    ],
  };
  return [
    ...(section ? [breadcrumbs] : [
      {
        '@context': context, '@type': 'WebSite', '@id': website,
        name: 'RecTG', url: root, inLanguage: 'zh-CN', description: seo.description,
      },
      {
        '@context': context, '@type': 'Organization', '@id': root + '#organization',
        name: 'RecTG', url: root, logo: root + 'favicon.png',
      },
    ]),
    {
      '@context': context, '@type': 'CollectionPage', '@id': url + '#collection',
      url, name: seo.title, description: seo.description, inLanguage: 'zh-CN',
      isPartOf: { '@id': website }, mainEntity: { '@id': listId },
    },
    {
      '@context': context, '@type': 'ItemList', '@id': listId,
      name: section ? section.name + ' Telegram 资源' : 'RecTG 精选资源',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem', position: index + 1, name: item.title,
        url: root + 'p/' + encodeURIComponent(item.id) + '/',
      })),
    },
  ];
}
