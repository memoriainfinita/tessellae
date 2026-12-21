// SPDX-License-Identifier: GPL-3.0-or-later
import { suite } from '../conformance/src/config.ts';

export default suite({ optimize: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime']});
