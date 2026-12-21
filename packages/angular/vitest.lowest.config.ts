// SPDX-License-Identifier: GPL-3.0-or-later
// The same tests with Angular 20.0.0, the lowest version supported.
import { aliased, suite } from '../conformance/src/config.ts';

export default {
  ...suite({
    plugins: [
      aliased({
        '@angular/compiler': 'ng-compiler-20',
        '@angular/core': 'ng-core-20',
        '@angular/common': 'ng-common-20',
        '@angular/platform-browser': 'ng-platform-browser-20',
      }),
    ],
    optimize: ['@angular/compiler', '@angular/core', '@angular/common', '@angular/platform-browser'],
    define: { 'import.meta.env.LOWEST': 'true' },
  }),
  cacheDir: 'node_modules/.vite-lowest',
};
