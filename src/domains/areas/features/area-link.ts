export function areaLink(place: string, area: string | null) {
  const work = '/' + encodeURIComponent(place) + '/work';
  return area === null ? work : work + '?area=' + encodeURIComponent(area);
}
