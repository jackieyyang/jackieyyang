// Generates assets/stats-{light,dark}.svg from the GitHub GraphQL API.
import fs from 'node:fs';

const USER = process.env.GH_USER || 'jackieyyang';
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error('GITHUB_TOKEN is required');

const q = `query($login:String!){user(login:$login){
  followers{totalCount}
  contributionsCollection{totalCommitContributions restrictedContributionsCount contributionCalendar{totalContributions}}
  pullRequests{totalCount} issues{totalCount}
  repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,orderBy:{field:STARGAZERS,direction:DESC}){
    totalCount nodes{stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}}}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-stats' },
  body: JSON.stringify({ query: q, variables: { login: USER } }),
});
const json = await res.json();
if (json.errors) throw new Error(JSON.stringify(json.errors));
const u = json.data.user;

const repos = u.repositories.nodes;
const stars = repos.reduce((a, r) => a + r.stargazerCount, 0);
const langs = {};
for (const r of repos) for (const e of r.languages.edges) {
  const l = (langs[e.node.name] ||= { size: 0, color: e.node.color || '#a1a1aa' });
  l.size += e.size;
}
const total = Object.values(langs).reduce((a, l) => a + l.size, 0) || 1;
const top = Object.entries(langs).sort((a, b) => b[1].size - a[1].size).slice(0, 6)
  .map(([name, l]) => ({ name: name.replace('Jupyter Notebook', 'Jupyter'), color: l.color, pct: (l.size / total) * 100 }));

const fmt = n => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n));
const metrics = [
  ['Stars', stars],
  ['Contributions (1y)', u.contributionsCollection.contributionCalendar.totalContributions],
  ['Pull requests', u.pullRequests.totalCount],
  ['Issues', u.issues.totalCount],
  ['Repositories', u.repositories.totalCount],
  ['Followers', u.followers.totalCount],
];

const F = "Geist,Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const THEMES = {
  light: { bg: '#ffffff', bd: '#e4e4e7', fg: '#09090b', mu: '#71717a', track: '#f4f4f5' },
  dark: { bg: '#09090b', bd: '#27272a', fg: '#fafafa', mu: '#a1a1aa', track: '#27272a' },
};
const W = 840, H = 200, GAP = 16, CW = (W - GAP) / 2;

function card(c) {
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub stats for ${USER}">`;
  // Stats card
  o += `<rect x=".5" y=".5" width="${CW - 1}" height="${H - 1}" rx="12" fill="${c.bg}" stroke="${c.bd}"/>`;
  o += `<text x="24" y="38" font-family="${F}" font-size="14" font-weight="600" fill="${c.fg}">Stats</text>`;
  metrics.forEach(([k, v], i) => {
    const col = i % 3, row = Math.floor(i / 3), x = 24 + col * ((CW - 48) / 3), y = 88 + row * 64;
    o += `<text x="${x}" y="${y}" font-family="${F}" font-size="24" font-weight="600" letter-spacing="-0.5" fill="${c.fg}">${fmt(v)}</text>`;
    o += `<text x="${x}" y="${y + 20}" font-family="${F}" font-size="12" fill="${c.mu}">${esc(k)}</text>`;
  });
  // Languages card
  const x0 = CW + GAP;
  o += `<rect x="${x0 + .5}" y=".5" width="${CW - 1}" height="${H - 1}" rx="12" fill="${c.bg}" stroke="${c.bd}"/>`;
  o += `<text x="${x0 + 24}" y="38" font-family="${F}" font-size="14" font-weight="600" fill="${c.fg}">Top languages</text>`;
  const bw = CW - 48; let bx = x0 + 24;
  o += `<clipPath id="bar"><rect x="${x0 + 24}" y="58" width="${bw}" height="8" rx="4"/></clipPath><g clip-path="url(#bar)"><rect x="${x0 + 24}" y="58" width="${bw}" height="8" fill="${c.track}"/>`;
  for (const l of top) { const w = (l.pct / 100) * bw; o += `<rect x="${bx}" y="58" width="${w}" height="8" fill="${l.color}"/>`; bx += w; }
  o += `</g>`;
  top.forEach((l, i) => {
    const col = i % 2, row = Math.floor(i / 2), x = x0 + 24 + col * (bw / 2), y = 104 + row * 30;
    o += `<circle cx="${x + 5}" cy="${y - 4}" r="5" fill="${l.color}"/>`;
    o += `<text x="${x + 18}" y="${y}" font-family="${F}" font-size="13" fill="${c.fg}">${esc(l.name)}</text>`;
    o += `<text x="${x + bw / 2 - 24}" y="${y}" text-anchor="end" font-family="${F}" font-size="12" fill="${c.mu}">${l.pct.toFixed(1)}%</text>`;
  });
  return o + '</svg>';
}

fs.mkdirSync('assets', { recursive: true });
for (const [k, c] of Object.entries(THEMES)) fs.writeFileSync(`assets/stats-${k}.svg`, card(c));
console.log('stars', stars, 'langs', top.map(l => l.name).join(','));
