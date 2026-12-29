// The links in our emails, with Expo's own code: what a build sends to Supabase, and which screen it opens.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// What expo-linking and expo-router read from the phone, as it is in a release build.
const module = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const STUBS = {
  'expo-constants': module(`
    export const ExecutionEnvironment = { StoreClient: 'storeClient', Standalone: 'standalone', Bare: 'bare' };
    export default { executionEnvironment: 'standalone', expoConfig: { scheme: 'mjeku' } };`),
  'expo/internal/bundle-origin': module('export const getBundleOrigin = () => null;'),
  'react-native': module(`export const Platform = { OS: 'ios', select: (all) => all.ios ?? all.default };`),
  'expo-modules-core': module(`export const Platform = { OS: 'ios', select: (all) => all.ios ?? all.default };`),
};
globalThis.__DEV__ = false;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'expo-linking') {
      // Each package gets the real file it uses; the whole of expo-linking needs a phone.
      const file = context.parentURL.includes('expo-router') ? 'devLaunchURL' : 'createURL';
      return { url: new URL(`../node_modules/expo-linking/build/${file}.js`, import.meta.url).href, format: 'module', shortCircuit: true };
    }
    if (STUBS[specifier]) return { url: STUBS[specifier], format: 'module', shortCircuit: true };
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !specifier.endsWith('.js')) return next(`${specifier}.js`, context);
      throw error;
    }
  },
});

const { emailLink } = await import('../src/lib/appLinks.ts');
const { extractExpoPathFromURL } = (await import('../node_modules/expo-router/build/fork/extractPathFromURL.js')).default;

test('a build sends the addresses that are listed in Supabase', () => {
  assert.equal(emailLink('login'), 'mjeku://login');
  assert.equal(emailLink('reset-password'), 'mjeku://reset-password');
});

test('expo-router opens the right screen from them, with the code Supabase adds', () => {
  assert.equal(extractExpoPathFromURL([], `${emailLink('reset-password')}?code=abc`), 'reset-password?code=abc');
  assert.equal(extractExpoPathFromURL([], `${emailLink('login')}?code=abc`), 'login?code=abc');
});
