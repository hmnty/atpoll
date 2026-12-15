// Checks the lexicons: each one parses as a lexicon, every ref names a
// definition that exists, and every example record in examples/ is valid.
// `vendor/` holds the two outside lexicons ours refer to, for this check only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Lexicons, jsonToLex } from '@atproto/lexicon';

const root = new URL('..', import.meta.url).pathname;
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function* jsonFiles(dir) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) yield* jsonFiles(path);
		else if (entry.name.endsWith('.json')) yield path;
	}
}

const ours = [...jsonFiles(join(root, 'lexicons'))].map(readJson);
const vendor = [...jsonFiles(join(root, 'scripts/vendor'))].map(readJson);
const lexicons = new Lexicons();
let failures = 0;
const fail = (what, err) => {
	failures++;
	console.error(`✗ ${what}: ${err?.message ?? err}`);
};

for (const doc of [...vendor, ...ours]) {
	try {
		lexicons.add(doc);
	} catch (err) {
		fail(doc.id, err);
	}
}

// Every ref, in unions too, must name a definition that exists.
function* refsIn(node) {
	if (Array.isArray(node)) for (const n of node) yield* refsIn(n);
	else if (node && typeof node === 'object') {
		if (node.type === 'ref') yield node.ref;
		if (node.type === 'union') yield* node.refs;
		for (const v of Object.values(node)) yield* refsIn(v);
	}
}
for (const doc of ours) {
	for (const ref of new Set(refsIn(doc.defs))) {
		const full = ref.startsWith('#') ? `${doc.id}${ref}` : ref;
		try {
			lexicons.getDefOrThrow(full);
		} catch (err) {
			fail(`${doc.id} → ${ref}`, err);
		}
	}
}

// Each example names its collection in $type.
for (const path of jsonFiles(join(root, 'examples'))) {
	const record = jsonToLex(readJson(path));
	try {
		lexicons.assertValidRecord(record.$type, record);
	} catch (err) {
		fail(path.slice(root.length), err);
	}
}

if (failures) {
	console.error(`\n${failures} problem(s).`);
	process.exit(1);
}
console.log(`✓ ${ours.length} lexicons and every example are valid.`);
