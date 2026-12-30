const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const pass = (label) => process.stdout.write(`PASS  ${label}\n`);

const quotesSource = read('src/constants/motivationalQuotes.ts');
const quoteIds = [...quotesSource.matchAll(/id:\s*'quote-(\d+)'/g)].map((m) => m[1]);
assert.strictEqual(quoteIds.length, 50, 'Expected exactly 50 motivational quotes');
assert.strictEqual(new Set(quoteIds).size, 50, 'Quote IDs must be unique');
assert(quoteIds.includes('01') && quoteIds.includes('50'), 'Quote range must be 01..50');
assert(quotesSource.includes('maskQuoteProfanity'), 'Profanity mask function is missing');
pass('50 quotes and unique IDs');

// Run the actual quote masker, not a copy of its implementation.
const ts = require('typescript');
const vm = require('vm');
const quoteJs = ts.transpile(quotesSource, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
const quoteModule = { exports: {} };
vm.runInNewContext(quoteJs, { module: quoteModule, exports: quoteModule.exports, require });
const masked = quoteModule.exports.maskQuoteProfanity('Проверка: пидор, сука!');
assert(!masked.includes('пидор') && !masked.includes('сука'), 'Profanity was not masked');
assert(masked.includes('•••'), 'Mask placeholder was not inserted');
const profanityNeedles = ['пидор', 'сука', 'бляд', 'ёбан', 'ебан', 'ебёшь', 'мудила', 'лох', 'хуй', 'пизд', 'говно', 'дерьмо', 'мразь'];
for (const quote of quoteModule.exports.MOTIVATIONAL_QUOTES) {
  const cleanDisplay = quoteModule.exports.maskQuoteProfanity(quote.text).toLowerCase();
  for (const needle of profanityNeedles) assert(!cleanDisplay.includes(needle), `Profanity leak in ${quote.id}: ${needle}`);
}
pass('quote eye-toggle masking across all 50 quotes');

const anatomy = read('src/components/MuscleAnatomyGraphic.tsx');
for (const group of ["fill('chest')", "fill('back')", "fill('shoulders')", "fill('biceps')", "fill('triceps')", "fill('legs')", "fill('abs')"]) {
  assert(anatomy.includes(group), `Anatomy map is missing ${group}`);
}
assert(anatomy.includes("setSide('front')") && anatomy.includes("setSide('back')"), 'Front/back view switch is missing');
assert(anatomy.includes('rangeDays') && anatomy.includes('onRangeChange'), '7/30 day range switch is missing');
assert((anatomy.match(/<Path\b/g) || []).length >= 25, 'Anatomy vector model is unexpectedly incomplete');
pass('front/back anatomy and seven muscle groups');

const timer = read('src/components/RestTimerOverlay.tsx');
assert(timer.includes('useState(true)'), 'Rest timer must start fullscreen');
assert(timer.includes('setExpanded(false)') && timer.includes('setExpanded(true)'), 'Timer collapse/expand controls are missing');
assert(timer.includes('onAddSeconds(-15)') && timer.includes('onAddSeconds(30)'), 'Timer adjustment controls are missing');
assert(timer.includes('onReset') && timer.includes('onDismiss'), 'Timer reset/finish handlers are missing');
pass('fullscreen rest timer and controls');

const profiles = read('src/screens/ProfilesScreen.tsx');
for (const stale of ['КАЛЬКУЛЯТОР ГРАММОВОК', 'FATSECRET_OFFLINE_CATALOG', 'foodGramsInput', 'handleAddFoodGramLog']) {
  assert(!profiles.includes(stale), `Obsolete duplicate food calculator remains: ${stale}`);
}
assert(profiles.includes('goalChoiceCard') && profiles.includes("'mass', 'recomp', 'strength', 'maintenance'"), 'Training goal cards are missing');
pass('profile calculator removal and training goal cards');

const nutrition = read('src/screens/NutritionScreen.tsx');
assert(nutrition.includes('grams'), 'Nutrition diary portion amount field is missing');
pass('nutrition diary portion entry retained');

const analytics = read('src/screens/AnalyticsScreen.tsx');
assert.strictEqual((analytics.match(/<SvgLineChart\b/g) || []).length, 2, 'Expected only the two essential progress charts');
assert(analytics.includes('MuscleAnatomyGraphic'), 'Anatomy map is missing from progress');
assert(!/1RM|1ПМ|oneRm/i.test(analytics), 'Estimated max terminology remains visible in analytics');
pass('two essential charts and actual working-weight labels');

const activeWorkout = read('src/screens/ActiveWorkoutScreen.tsx');
assert(activeWorkout.includes('getHistoricalBestWorkingWeight'), 'Actual working-weight record helper is missing');
assert(!/calculateEpley1RM|getHistoricalBest1RM|1RM|1ПМ/.test(activeWorkout), 'Estimated 1RM logic remains in active workout');
pass('actual load progression; no estimated 1RM');

const workouts = read('src/screens/WorkoutsScreen.tsx');
assert(workouts.includes("import {\n  Play,") && workouts.includes('  Flame,'), 'Flame streak icon import is missing');
assert(workouts.includes('СЕРИЯ БЕЗ ПРОПУСКОВ'), 'Training streak card is missing');
assert(workouts.includes('styles.deleteProgramBtn') && workouts.includes('accessibilityLabel={`Удалить программу'), 'Program delete button is missing');
pass('training streak and accessible delete button');

const appConfig = JSON.parse(read('app.json'));
assert.strictEqual(appConfig.expo.name, 'МОЙЯ', 'Visible app name must be МОЙЯ');
assert.strictEqual(appConfig.expo.version, '1.4.0', 'App version must be 1.4.0');
assert(Number(appConfig.expo.android.versionCode) >= 5, 'Android versionCode must be incremented');
pass('app branding and Android update version');

process.stdout.write('\nAll MOYA 1.4 source checks passed.\n');
