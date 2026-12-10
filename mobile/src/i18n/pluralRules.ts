// Hermes on iOS has no usable Intl.PluralRules for cs/de, so i18next fell back to one/other
// and Czech count 2 resolved to `_other`. The force variant is used because the conditional
// polyfill.js only checks the default "en" locale and would skip installing. Locale data must
// load after the polyfill; only the supported locales are bundled.
import '@formatjs/intl-pluralrules/polyfill-force.js';
import '@formatjs/intl-pluralrules/locale-data/cs.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/de.js';
