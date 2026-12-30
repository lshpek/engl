const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const out = process.argv[3];
const SKIP = new Set(['е', 'Как дела?', 'Мотивируй!', 'Сколько белка?', 'Что поесть?', 'Что сегодня по плану?', 'Хм, интересный вопрос. Я всё же тренер, а не оракул: спроси про зал, еду или мотивацию — там я бог.']);
// include the "Хм..." line back: it IS a spoken fallback. Remove from SKIP:
SKIP.delete('Хм, интересный вопрос. Я всё же тренер, а не оракул: спроси про зал, еду или мотивацию — там я бог.');
const re = /'([^'\r\n]*[А-Яа-яЁё][^'\r\n]*)'/g;
const seen = new Set(); const lines = [];
let m;
while ((m = re.exec(src))) {
  const t = m[1].trim();
  if (SKIP.has(t) || /\{[a-z_]+\}/.test(t)) continue; // dynamic templates need fallback clips instead
  if (seen.has(t)) continue; seen.add(t); lines.push(t);
}
const extra = [
  'Здорово, атлет! Я Хирон — твой тренер-олимпиец. Спрашивай или жми на микрофон.',
  'Слушаю тебя, атлет. Говори!',
  'Атлет, я на связи.',
  'Что-то я задумался. Повтори, атлет?',
  // озвученные замены для реплик с цифрами (цифры остаются в тексте на экране)
  'Белок — на экране. Добери — и мышцы скажут спасибо.',
  'Белок в норме. Красавец!',
  'Тренировки — на экране. Открывай программу — и вперёд, Олимп ждёт.',
  'Сегодня ты уже закрыл тренировку. Отдых — тоже часть плана.',
  'Цифры недели — на экране. Скромно? Тогда вперёд, поправим цифры.',
  'Серия растёт. Так держать, атлет.',
  'Цифры — на экране, атлет. Коротко: не ной и делай. Олимп любит упорных.',
];
for (const t of extra) { if (!seen.has(t)) { seen.add(t); lines.push(t); } }
const entries = lines.map((text, i) => ({ id: 'chiron_' + String(i + 1).padStart(3, '0'), text }));
fs.mkdirSync(require('path').dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(entries, null, 1), 'utf8');
console.log('lines:', entries.length);
