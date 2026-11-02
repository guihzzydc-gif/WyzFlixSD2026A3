// Loaded only by the isolated theme test runner. Never contact production services.
const allowed = value => {
  const url = new URL(typeof value === 'string' || value instanceof URL ? value : value.url);
  if (!['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw new Error('LOCAL_TEST_BLOCKED_EXTERNAL_REQUEST');
};
const originalFetch = globalThis.fetch;
globalThis.fetch = function(input, options) { allowed(input); return originalFetch(input, options); };
for (const name of ['http','https']) {
  const module = require('node:'+name);
  for (const method of ['get','request']) {
    const original=module[method];
    module[method]=function(input,...args) {
      if(typeof input==='string'||input instanceof URL) allowed(input);
      else if(input?.hostname && !['localhost','127.0.0.1','::1'].includes(input.hostname)) throw new Error('LOCAL_TEST_BLOCKED_EXTERNAL_REQUEST');
      return original.call(this,input,...args);
    };
  }
}
