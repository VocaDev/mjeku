// Lets plain node run the app's TypeScript modules in tests: resolves "@/…" and extensionless imports, and strips the
// types with the project's own `typescript`. Only modules without React Native can be loaded this way.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

import ts from 'typescript';

const src = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const path = specifier.startsWith('@/') ? new URL(specifier.slice(2), src).href : specifier;
    if (path.startsWith('.') || path.startsWith('file:')) {
      const url = new URL(`${path}.ts`, context.parentURL);
      if (existsSync(url)) return { url: url.href, shortCircuit: true };
    }
    return next(path, context);
  },
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
