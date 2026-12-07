import { createRequire } from 'node:module';
import { writeFile, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

// Bundle actual components for server rendering, with the integration flags off.
// This avoids adding a test framework or changing production configuration.
const entry = `
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './src/features/auth/context/AuthContext.jsx';
import MemberGate from './src/features/auth/components/MemberGate.jsx';
import AuthPage from './src/features/auth/pages/AuthPage.jsx';
import InquiryForm from './src/features/partners/components/InquiryForm.jsx';
import * as api from './src/services/memberApi.js';

assert.equal(api.safeReturnPath('//evil.example'), '/gyms');
assert.equal(api.safeReturnPath('https://evil.example'), '/gyms');
assert.equal(api.safeReturnPath('/'), '/');
assert.equal(api.safeReturnPath('/compare'), '/compare');
assert.equal(api.safeReturnPath('/compare?tab=coaches'), '/compare?tab=coaches');
assert.equal(api.safeReturnPath('/admin/trainers'), '/admin/trainers');
assert.equal(api.safeReturnPath('/gyms/forge-fitness'), '/gyms/forge-fitness');
assert.equal(api.safeReturnPath('/login'), '/gyms');
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/v1/test');
    assert.equal(options.headers.Authorization, 'Bearer fixture-session-token');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(options.method, 'PUT');
    assert.equal(options.body, JSON.stringify({ example: true }));
    return new Response(JSON.stringify({ data: { accepted: true } }), { status: 200 });
  };
  assert.deepEqual(await api.memberRequest('/test', { method: 'PUT', body: { example: true }, accessToken: 'fixture-session-token' }), { accepted: true });
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'Not authorized' } }), { status: 401 });
  await assert.rejects(api.memberRequest('/test'), { status: 401, message: 'Please sign in to continue.' });
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'Internal service configuration' } }), { status: 503 });
  await assert.rejects(api.memberRequest('/test'), { status: 503, message: 'This service is temporarily unavailable. Please try again.' });
  globalThis.fetch = async () => new Response('{}', { status: 200 });
  await assert.rejects(api.memberRequest('/test'), /temporarily unavailable/);
} finally { globalThis.fetch = originalFetch; }
const wrap = child => renderToString(React.createElement(AuthProvider, null, React.createElement(MemoryRouter, null, child)));
const gate = wrap(React.createElement(MemberGate, null, React.createElement('div', null, 'PRIVATE_COMPARISON_CONTENT')));
assert(!gate.includes('PRIVATE_COMPARISON_CONTENT'));
assert(gate.includes('/login?next='));
for (const mode of ['login','signup','recovery','new-password']) {
  const auth = wrap(React.createElement(AuthPage, { mode }));
  assert(auth.includes('disabled'));
  assert(auth.includes('Account services are temporarily unavailable.'));
}
const inquiry = renderToString(React.createElement(InquiryForm));
assert(inquiry.includes('Check form (preview)'));
assert(inquiry.includes('nothing will be sent'));
assert(inquiry.includes('type="email"'));
assert(inquiry.includes('name="consent"'));
console.log('Frontend checks passed: safe return links, bearer transport, API errors, guest gate, and unconfigured form states.');
`;
const filename = path.resolve('scripts/.frontend-check.generated.mjs');
try {
  const result = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), sourcefile: 'frontend-check.jsx', loader: 'jsx' },
    bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    external: ['react', 'react-dom', 'react-dom/server'],
    banner: { js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);" },
    loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl' },
    define: { __GYMIFY_DEMO__: 'false', 'import.meta.env': JSON.stringify({ DEV: false, VITE_INQUIRY_API_ENABLED: 'false' }) },
  });
  await writeFile(filename, result.outputFiles[0].text);
  await import(pathToFileURL(filename).href);
} finally { await unlink(filename).catch(() => {}); }
