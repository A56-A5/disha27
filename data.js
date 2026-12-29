/* DISHA ’27 data layer.
   Demo mode (default): everything lives in this browser's localStorage.
   Live mode: fill in the two Supabase values below and run supabase.sql. */
const DISHA_CONFIG = {
  supabaseUrl: '',        // e.g. https://abcd1234.supabase.co
  supabaseAnonKey: '',    // the project's public "anon" key
  siteUrl: ''             // e.g. https://disha27.example.com/  (used to build invite links)
};

const EVENT = {
  name: 'DISHA ’27 Awards',
  date: 'Date to be announced',
  doorsOpen: '9:15 AM',
  start: '9:30 AM',
  venue: 'Christ College of Engineering (Autonomous), Irinjalakuda, Thrissur, Kerala',
  mapQuery: 'Christ College of Engineering Irinjalakuda'
};

const DishaData = (() => {
  const cfg = DISHA_CONFIG;
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const inviteLink = t => (cfg.siteUrl ? cfg.siteUrl.replace(/\/?$/, '/') + 'index.html' : new URL('index.html', location.href).href) + '?t=' + t;
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

  /* ---------- Live (Supabase REST, no library needed) ---------- */
  const H = (tok) => ({ apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || cfg.supabaseAnonKey) });
  async function api(path, opt = {}) {
    const r = await fetch(cfg.supabaseUrl + path, opt);
    if (!r.ok) throw new Error(await r.text());
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  const rpc = (fn, body) => api('/rest/v1/rpc/' + fn, { method: 'POST', headers: H(), body: JSON.stringify(body) });
  const session = () => JSON.parse(sessionStorage.getItem('disha_admin') || 'null');
  const norm = rows => rows.map(r => ({ ...r, rsvp: Array.isArray(r.rsvps) ? r.rsvps[0] || null : r.rsvps || null }));

  const liveApi = {
    getInvite: t => rpc('get_invitee', { p_token: t }),
    submitRsvp: (t, d) => rpc('submit_rsvp', { p_token: t, p_data: d }),
    async signIn(email, password) {
      const s = await api('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      sessionStorage.setItem('disha_admin', JSON.stringify({ token: s.access_token, email }));
    },
    signOut() { sessionStorage.removeItem('disha_admin'); },
    isSignedIn: () => !!session(),
    async listAll() { return norm(await api('/rest/v1/invitees?select=*,rsvps(*)&order=name', { headers: H(session().token) })); },
    async addInvitees(rows) {
      return api('/rest/v1/invitees', { method: 'POST', headers: { ...H(session().token), Prefer: 'return=minimal' }, body: JSON.stringify(rows) });
    },
    async deleteInvitee(id) { return api('/rest/v1/invitees?id=eq.' + id, { method: 'DELETE', headers: H(session().token) }); }
  };

  /* ---------- Demo (localStorage) ---------- */
  const KEY = 'disha_demo_v1';
  const now = Date.now();
  const R = (attending, o = {}) => ({ attending, guests: 0, food: null, allergy: null, diet: null, access: null, updates: true, source: 'Email invitation', notes: null, consent: true, responded_at: new Date(now - Math.random() * 6e8).toISOString(), ...o });
  function seed() {
    const people = [
      ['Dr. Anitha Menon', 'Kerala Startup Mission', 'Director', 'Guest', R(true, { food: 'Vegetarian', guests: 1, source: 'Personal invitation' })],
      ['Lakshmi Nair', 'Infosys', 'Engineering Manager', 'Alumna', R(true, { food: 'Non-vegetarian', allergy: 'Peanuts', source: 'Social media' })],
      ['Priya Varghese', 'Federal Bank', 'Data Lead', 'Alumna', R(true, { food: 'Non-vegetarian', access: 'Wheelchair access to the stage', consent: false })],
      ['Meera Krishnan', 'IIT Palakkad', 'Professor', 'Guest', R(true, { food: 'Vegan', diet: 'No dairy', guests: 2, source: 'Through an organisation' })],
      ['Ayesha Rahman', 'TCS', 'Senior Analyst', 'Alumna', R(false, { source: 'Email invitation' })],
      ['Sneha Joseph', 'UST', 'Product Manager', 'Alumna', R(true, { food: 'Vegetarian', source: 'Social media' })],
      ['Divya Pillai', 'Kerala Police', 'Cyber Cell Officer', 'Guest', R(true, { food: 'Jain', notes: 'Will arrive around 9:45 AM', source: 'Personal invitation' })],
      ['Fathima Noor', 'CUSAT', 'Research Scholar', 'Guest', R(false, { updates: false })],
      ['Revathi Das', 'Zoho', 'Developer', 'Alumna', null],
      ['Neha Thomas', 'Google', 'Software Engineer', 'Alumna', null],
      ['Sarah Mathew', 'Techno Park', 'Founder', 'Guest', null],
      ['Gayathri Iyer', 'Accenture', 'Consultant', 'Alumna', null]
    ];
    return people.map((p, i) => ({
      id: 'd' + i, token: 'demo-' + p[0].split(' ').slice(-2)[0].toLowerCase().replace(/\W/g, ''),
      name: p[0], email: p[0].split(' ')[1].toLowerCase() + '@example.com', phone: '9' + String(800000000 + i * 1111111).slice(0, 9),
      org: p[1], designation: p[2], category: p[3], rsvp: p[4]
    }));
  }
  const load = () => { let d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!d) { d = seed(); save(d); } return d; };
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));

  const demoApi = {
    async getInvite(t) { const i = load().find(x => x.token === t); return i ? { name: i.name, org: i.org, designation: i.designation, phone: i.phone, rsvp: i.rsvp } : null; },
    async submitRsvp(t, d) {
      const all = load(), i = all.find(x => x.token === t); if (!i) throw new Error('Invalid invite');
      if (d.phone) i.phone = d.phone;
      const { phone, ...rsvp } = d; i.rsvp = { ...rsvp, responded_at: new Date().toISOString() }; save(all);
    },
    async signIn() {}, signOut() {}, isSignedIn: () => true,
    async listAll() { return load(); },
    async addInvitees(rows) { const all = load(); rows.forEach(r => all.push({ id: 'd' + rand().slice(0, 8), token: rand(), rsvp: null, ...r })); save(all); },
    async deleteInvitee(id) { save(load().filter(x => x.id !== id)); },
    reset() { localStorage.removeItem(KEY); },
    demoLinks: () => load().slice(0, 3).map(i => ({ name: i.name, url: inviteLink(i.token) }))
  };

  return { live, inviteLink, ...(live ? liveApi : demoApi) };
})();
