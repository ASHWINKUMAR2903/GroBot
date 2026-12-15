import app from '../index.js';

export default function handler(req, res) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const origPath = urlObj.searchParams.get('__path');
  if (origPath !== null) {
    urlObj.searchParams.delete('__path');
    const qs = urlObj.searchParams.toString();
    req.url = `/${origPath.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
  }
  return app(req, res);
}
