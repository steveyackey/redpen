// The API of the example in content/docs/example-api/, for its "Try it". Cloudflare Pages runs it at /example-api/.
// It keeps nothing: what is sent is checked and answered. `static/_routes.json` keeps every other address away from it.
const PLANETS = [
  { id: 'mercury', name: 'Mercury', year: 88, rings: false, kind: 'rocky' },
  { id: 'venus', name: 'Venus', year: 225, rings: false, kind: 'rocky' },
  { id: 'earth', name: 'Earth', year: 365, rings: false, kind: 'rocky' },
  { id: 'mars', name: 'Mars', year: 687, rings: false, kind: 'rocky' },
  { id: 'jupiter', name: 'Jupiter', year: 4333, rings: true, kind: 'giant' },
  { id: 'saturn', name: 'Saturn', year: 10759, rings: true, kind: 'giant' },
  { id: 'uranus', name: 'Uranus', year: 30687, rings: true, kind: 'giant' },
  { id: 'neptune', name: 'Neptune', year: 60190, rings: true, kind: 'giant' },
];
const KINDS = ['rocky', 'giant'];
const KEY = 'demo';
const MOST_BYTES = 2000;

// Any site may ask, because there is nothing here to protect, and a copy of the docs on localhost works too.
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (status, body, more = {}) => new Response(body === undefined ? null : JSON.stringify(body, null, 2) + '\n', { status, headers: { ...HEADERS, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...more } });
const refuse = (status, error, more) => reply(status, { error }, more);

function list(query) {
  const kind = query.get('kind');
  if (kind !== null && !KINDS.includes(kind)) return refuse(400, '`kind` is rocky or giant.');
  const limit = query.get('limit') ?? '8';
  if (!/^[1-8]$/.test(limit)) return refuse(400, '`limit` is a number from 1 to 8.');
  const found = PLANETS.filter((one) => kind === null || one.kind === kind);
  return reply(200, { planets: found.slice(0, Number(limit)), total: found.length });
}

async function add(request) {
  const long = () => refuse(413, 'That is too much for a planet.');
  if (Number(request.headers.get('Content-Length') ?? 0) > MOST_BYTES) return long();
  const text = await request.text();
  if (text.length > MOST_BYTES) return long();
  let given;
  try { given = JSON.parse(text); } catch { return refuse(400, 'The body is not JSON.'); }
  const { name, year = 365, rings = false, kind = 'rocky' } = given ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > 40) return refuse(422, '`name` is a text with 1 to 40 characters.');
  if (!Number.isInteger(year) || year < 1 || year > 100000) return refuse(422, '`year` is a whole number from 1 to 100000.');
  if (typeof rings !== 'boolean') return refuse(422, '`rings` is true or false.');
  if (!KINDS.includes(kind)) return refuse(422, '`kind` is rocky or giant.');
  const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'planet';
  if (PLANETS.some((one) => one.id === id)) return refuse(409, 'There is a planet with this name.');
  return reply(201, { id, name: name.trim(), year, rings, kind });
}

/** A HEAD request is a GET without the body. */
export async function onRequest({ request }) {
  const response = await answer(request, request.method === 'HEAD' ? 'GET' : request.method);
  return request.method === 'HEAD' ? new Response(null, response) : response;
}

function answer(request, method) {
  const { pathname, searchParams } = new URL(request.url);
  const [what, id, ...rest] = pathname.replace(/^\/example-api\/?/, '').replace(/\/$/, '').split('/');
  if (what !== 'planets' || rest.length) return refuse(404, 'There is nothing at this address.');
  const allowed = id === undefined ? 'GET, POST' : 'GET, DELETE';
  if (method === 'OPTIONS') return reply(204, undefined, { 'Access-Control-Allow-Methods': allowed, 'Access-Control-Allow-Headers': 'Content-Type, X-API-Key', 'Access-Control-Max-Age': '86400' });
  if (!allowed.split(', ').includes(method)) return refuse(405, 'Use ' + allowed.replace(', ', ' or ') + ' here.', { Allow: allowed });
  if (method !== 'GET' && request.headers.get('X-API-Key') !== KEY) return refuse(401, 'Send the key `demo` in the header X-API-Key.');
  if (id === undefined) return method === 'GET' ? list(searchParams) : add(request);
  const planet = PLANETS.find((one) => one.id === id);
  if (!planet) return refuse(404, 'There is no planet with this id.');
  return method === 'GET' ? reply(200, planet) : reply(204);
}
