// SPDX-License-Identifier: GPL-3.0-or-later
// Compiled in the browser, only in these tests; `pruebas/23-angular` has apps compiled ahead of time with Angular 20, 21 and 22.
import { suite } from '../conformance/src/config.ts';

export default suite({ optimize: ['@angular/compiler', '@angular/core', '@angular/common', '@angular/platform-browser'] });
