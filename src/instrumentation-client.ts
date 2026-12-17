const send = window.fetch.bind(window);

window.fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (method === 'GET' || method === 'HEAD') return send(input, init);
  const url = new URL(input instanceof Request ? input.url : input.toString(), location.href);
  const proof = document.querySelector<HTMLMetaElement>('meta[name="rogo-write"]')?.content;
  if (!proof || url.origin !== location.origin) return send(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set('x-rogo-write', proof);
  return send(input, { ...init, headers });
};
