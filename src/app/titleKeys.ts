import type { Route } from './route';

/** Khoá i18n tiêu đề theo tên route (tiêu đề tab trình duyệt và thông báo lỗi màn). */
export const TITLE_KEY: Partial<Record<Route['name'], string>> = {
  hub: 'nav.hub', campaign: 'nav.campaign', roster: 'nav.roster', hero: 'nav.roster', formation: 'nav.campaign',
  contracts: 'nav.contracts', arena: 'nav.arena', supply: 'nav.supply', guild: 'nav.guild', settings: 'nav.settings', battle: 'nav.battle',
  result: 'title.result', intro: 'title.intro', ending: 'title.ending', drill: 'drill.title', notFound: 'title.notFound',
};
