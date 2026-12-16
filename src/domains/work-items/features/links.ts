export function workUrl(place: string) {
  return '/' + encodeURIComponent(place) + '/work';
}

export function requestUrl(place: string, id: string) {
  return workUrl(place) + '/' + encodeURIComponent(id);
}
