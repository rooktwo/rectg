const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
});

export function capturedDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : null;
}

export function captureSummary(item) {
  const date = capturedDate(item.countCheckedAt);
  const label = item.typeName === '频道' ? '订阅' : item.typeName === '群组' ? '成员' : '月活';
  const when = date ? `${item.countStale ? '未刷新，上次采集于' : '采集于'} ${date}` : '未刷新';
  return `${item.typeName} · ${label}人数${when} · ${item.reviewPending === false ? '文本样本已审核' : '内容待复核'}`;
}
