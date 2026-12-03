// Test-only DOM for component tests under `node --test` (issue #50).
//
// Import this FIRST in a component test, before anything that loads
// react-dom: React decides at module load whether a DOM exists. Plain
// JavaScript with a sibling .d.ts (like nodeTestRunner.js) so the app
// TypeScript project needs neither @types/jsdom nor Node globals.
// Never imported by application code.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://jdwd40.com/coins/',
  pretendToBeVisual: true
});
const { window } = dom;

const GLOBALS = [
  'window', 'document', 'navigator', 'localStorage', 'sessionStorage',
  'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'HTMLFormElement', 'Element', 'Node', 'Text',
  'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'InputEvent', 'CustomEvent',
  'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'DOMException'
];
for (const key of GLOBALS) {
  Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true });
}
// React's act() environment flag: silences "not wrapped in act" warnings.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Layout APIs jsdom does not implement but the shell/dialog code touches.
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.matchMedia = window.matchMedia;
window.HTMLElement.prototype.scrollIntoView ??= function scrollIntoView() {};
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.ResizeObserver = globalThis.ResizeObserver;

/** A JWT-shaped token (far-future expiry) the AuthProvider accepts. */
export function fakeToken(userId) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ user_id: userId, exp: 4102444800 })}.sig`;
}

/** Sign a user in the way AuthProvider restores a session on load. */
export function signIn(user) {
  localStorage.setItem('token', fakeToken(user.id));
  localStorage.setItem('user', JSON.stringify(user));
}

export function signOut() {
  localStorage.clear();
}
