function withArea(url: string, area?: string | null) {
  return area ? url + '?' + new URLSearchParams({ area }) : url;
}

export function workUrl(place: string, area?: string | null) {
  return withArea('/' + encodeURIComponent(place) + '/work', area);
}

export function requestUrl(place: string, id: string, area?: string | null) {
  return withArea(workUrl(place) + '/' + encodeURIComponent(id), area);
}

export function reviewUrl(place: string, id: string) {
  return requestUrl(place, id) + '/review';
}
