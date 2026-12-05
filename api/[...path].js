// Única función serverless de Vercel: enruta TODO /api/* al handler común.
// Reemplaza a las ~15 funciones individuales (el plan Hobby permite máx. 12).
const demoHandler = require('./_demo-handler');

module.exports = async (req, res) => {
  const p = req.query && req.query.path;
  const slug = Array.isArray(p) ? p.join('/') : (p || '');
  return demoHandler(req, res, slug);
};
