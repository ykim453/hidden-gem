const json = (value, status=200, headers={}) => Response.json(value, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    ...headers
  }
});
const fail = (message, status=400) => json({error:message},status);
const isText = (s,n) => typeof s === 'string' && s.trim().length > 0 && s.length <= n;
const isPhoto = s => typeof s==='string' && s.length<=120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);
