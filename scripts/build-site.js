// Builds atpoll.space into site/dist: the hand-written pages in site/pages,
// and a reference page for each lexicon, generated from the JSON so the docs
// can't drift from it. The raw lexicons are copied beside their pages.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Marked } from 'marked';

const ORIGIN = 'https://atpoll.space';
const REPO = 'https://github.com/hmnty/atpoll';
const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'site/dist');
const lexDir = join(root, 'lexicons/space/atpoll');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const md = new Marked({
	renderer: {
		heading({ tokens, depth }) {
			const html = this.parser.parseInline(tokens);
			const id = slug(html);
			return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${html}</a></h${depth}>\n`;
		},
	},
});

function write(path, html) {
	const file = join(out, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, html);
}

const NAV = [
	['/standard/', 'Standard'],
	['/lexicons/', 'Lexicons'],
	['/implementing/', 'Implementing'],
];

function page({ path, title, description, body }) {
	const full = path === '/' ? 'atpoll: polls and surveys for atproto' : `${title} · atpoll`;
	const nav = NAV.map(([href, label]) =>
		`<a href="${href}"${path.startsWith(href) ? ' aria-current="page"' : ''}>${label}</a>`).join('');
	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${ORIGIN}${path}">
<meta property="og:type" content="${path === '/' ? 'website' : 'article'}">
<meta property="og:site_name" content="atpoll">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${ORIGIN}${path}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(full)}">
<meta name="twitter:description" content="${esc(description)}">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="bar"><div class="wrap">
<a class="logo" href="/">atpoll</a>
<nav>${nav}<a href="${REPO}">GitHub</a></nav>
</div></header>
<main class="wrap">
${body}
</main>
<footer class="wrap">An open standard for polls and surveys on atproto. MIT licensed. <a href="${REPO}">Source</a></footer>
</body>
</html>
`;
}

// ── Hand-written pages: a short front matter block, then Markdown ──────────

function readPage(file) {
	const text = readFileSync(file, 'utf8');
	const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
	if (!m) throw new Error(`${file}: no front matter`);
	const meta = Object.fromEntries(m[1].split('\n').map((l) => {
		const i = l.indexOf(':');
		return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
	}));
	for (const key of ['path', 'title', 'description']) if (!meta[key]) throw new Error(`${file}: no ${key}`);
	return { ...meta, body: md.parse(text.slice(m[0].length)) };
}

// ── Lexicon reference ──────────────────────────────────────────────────────

const lexicons = readdirSync(lexDir).sort().map((f) => JSON.parse(readFileSync(join(lexDir, f), 'utf8')));
// Records first, in the order they're used; shared defs last.
const ORDER = ['survey', 'response', 'results', 'ballot', 'defs'];
lexicons.sort((a, b) => ORDER.indexOf(a.id.split('.').pop()) - ORDER.indexOf(b.id.split('.').pop()));
const ours = new Set(lexicons.map((l) => l.id));

function refLink(ref, docId) {
	const [nsid, name = 'main'] = (ref.startsWith('#') ? docId + ref : ref).split('#');
	if (!ours.has(nsid)) return `<code>${esc(ref)}</code>`;
	const href = nsid === docId ? `#${name}` : `/lexicons/${nsid}/${name === 'main' ? '' : `#${name}`}`;
	return `<a href="${href}"><code>${esc(ref)}</code></a>`;
}

function typeOf(t, docId) {
	switch (t.type) {
		case 'ref': return refLink(t.ref, docId);
		case 'union': return `one of ${t.refs.map((r) => refLink(r, docId)).join(', ')}${t.closed ? '' : ', or another type'}`;
		case 'array': return `array of ${typeOf(t.items, docId)}`;
		case 'string': return t.format ? `string (${esc(t.format)})` : 'string';
		default: return esc(t.type);
	}
}

function notes(t) {
	const n = [];
	const isArray = t.type === 'array';
	if (t.minLength !== undefined) n.push(isArray ? `at least ${t.minLength}` : `min ${t.minLength} bytes`);
	if (t.maxLength !== undefined) n.push(isArray ? `at most ${t.maxLength}` : `max ${t.maxLength} bytes`);
	if (t.maxGraphemes !== undefined) n.push(`max ${t.maxGraphemes} characters`);
	if (t.minimum !== undefined) n.push(`min ${t.minimum}`);
	if (t.maximum !== undefined) n.push(`max ${t.maximum}`);
	if (t.accept) n.push(`accepts ${t.accept.map((a) => `<code>${esc(a)}</code>`).join(', ')}`);
	if (t.maxSize !== undefined) n.push(`max ${(t.maxSize / 1e6).toLocaleString('en')} MB`);
	if (t.knownValues) n.push(`known values: ${t.knownValues.map((v) => `<code>${esc(v)}</code>`).join(', ')}`);
	if (t.default !== undefined) n.push(`default <code>${esc(JSON.stringify(t.default))}</code>`);
	return n;
}

function propertiesTable(obj, docId) {
	const required = new Set(obj.required ?? []);
	const rows = Object.entries(obj.properties ?? {}).map(([name, t]) => {
		const limits = notes(t);
		const desc = t.description ? md.parseInline(t.description) : '';
		return `<tr><td><code>${esc(name)}</code>${required.has(name) ? ' <span class="req">required</span>' : ''}</td>` +
			`<td>${typeOf(t, docId)}</td><td>${desc}${limits.length ? `<div class="limits">${limits.join(' · ')}</div>` : ''}</td></tr>`;
	});
	if (!rows.length) return '<p class="muted">No fields.</p>';
	return `<div class="table"><table><thead><tr><th>Field</th><th>Type</th><th>Notes</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function defSection(name, def, docId) {
	const parts = [];
	const kind = { record: 'Record', space: 'Space', object: 'Object', token: 'Token' }[def.type] ?? def.type;
	const heading = name === 'main' ? kind : `<code>#${name}</code> <span class="kind">${kind}</span>`;
	parts.push(`<h2 id="${name}"><a class="anchor" href="#${name}">${heading}</a></h2>`);
	if (def.description) parts.push(`<p>${md.parseInline(def.description)}</p>`);
	if (def.type === 'record') {
		parts.push(`<p class="muted">Record key: <code>${esc(def.key)}</code></p>`);
		if (def.record.description) parts.push(`<p>${md.parseInline(def.record.description)}</p>`);
		parts.push(propertiesTable(def.record, docId));
	} else if (def.type === 'space') {
		parts.push(`<p class="muted">Space key: <code>${esc(def.key)}</code></p>`);
		parts.push(`<p>Collections:</p><ul>${def.collections.map((c) => `<li>${refLink(c, docId)}</li>`).join('')}</ul>`);
	} else if (def.type === 'object') {
		parts.push(propertiesTable(def, docId));
	}
	return parts.join('\n');
}

function lexiconPage(lex) {
	const main = lex.defs.main;
	const summary = lex.description ?? main?.description ?? '';
	const defs = Object.entries(lex.defs);
	const toc = defs.length > 3
		? `<nav class="toc"><strong>Definitions</strong> ${defs.map(([n]) => `<a href="#${n}"><code>${n === 'main' ? lex.id.split('.').pop() : `#${n}`}</code></a>`).join(' ')}</nav>`
		: '';
	const body = `<p class="crumb"><a href="/lexicons/">Lexicons</a></p>
<h1><code>${esc(lex.id)}</code></h1>
${summary ? `<p class="lead">${md.parseInline(summary)}</p>` : ''}
<p class="muted"><a href="/lexicons/${lex.id}.json">The lexicon as JSON</a></p>
${toc}
${defs.map(([n, d]) => defSection(n, d, lex.id)).join('\n')}`;
	const description = (summary || `The ${lex.id} lexicon.`).replace(/`/g, '').slice(0, 200);
	return page({ path: `/lexicons/${lex.id}/`, title: lex.id, description, body });
}

function lexiconIndex() {
	const rows = lexicons.map((lex) => {
		const main = lex.defs.main;
		const kind = main ? { record: 'Record', space: 'Space' }[main.type] : 'Shared definitions';
		const text = (lex.description ?? main?.description ?? '').split('. ')[0].replace(/\.$/, '');
		return `<tr><td><a href="/lexicons/${lex.id}/"><code>${lex.id}</code></a></td><td>${kind}</td><td>${md.parseInline(text)}.</td></tr>`;
	});
	const body = `<h1>Lexicons</h1>
<p class="lead">Every record, space and shared shape in the standard. These pages are generated from the lexicon files, so they always match them.</p>
<div class="table"><table><thead><tr><th>Lexicon</th><th>Kind</th><th>What</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
<p class="muted">Status: draft. Not yet published to the network.</p>`;
	return page({ path: '/lexicons/', title: 'Lexicons', description: 'Every atpoll lexicon: surveys, responses, results, the ballot space and the shared question types.', body });
}

// ── Build ──────────────────────────────────────────────────────────────────

rmSync(out, { recursive: true, force: true });
for (const file of readdirSync(join(root, 'site/pages')).filter((f) => f.endsWith('.md'))) {
	const p = readPage(join(root, 'site/pages', file));
	write(`${p.path}index.html`.replace(/^\//, ''), page(p));
}
write('lexicons/index.html', lexiconIndex());
for (const lex of lexicons) {
	write(`lexicons/${lex.id}/index.html`, lexiconPage(lex));
	write(`lexicons/${lex.id}.json`, `${JSON.stringify(lex, null, 2)}\n`);
}
write('404.html', page({ path: '/404', title: 'Not found', description: 'This page does not exist.', body: '<h1>Not found</h1><p>This page doesn’t exist. <a href="/">Go to the start</a>.</p>' }));
copyFileSync(join(root, 'site/style.css'), join(out, 'style.css'));
copyFileSync(join(root, 'site/tokens.css'), join(out, 'tokens.css'));
console.log(`✓ Built site/dist: ${readdirSync(join(root, 'site/pages')).length} pages, ${lexicons.length} lexicons.`);
