const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const ROWS = 6, COLS = 8;
const BRICK_W = 50, BRICK_H = 20, BRICK_GAP = 5;
const BOMBS = 5;     // פצצות רגילות: הורסות ריבוע של 3 על 3
const MEGA_BOMBS = 2; // פצצות מגה ⚡: המשחק נעצר והשחקן בוחר מה לפוצץ
const GOLD_BOMBS = 2; // פצצות זהב 💰: הורסות פלוס של 5 לבנים ונותנות מטבעות בונוס
const GOLD_BONUS = 5; // כמה מטבעות נותנת פצצת זהב

// מראה כל סוג פצצה: צבע המסגרת המהבהבת (RGB) והסמל
const BOMB_STYLES = {
  blast: { rgb: '255, 70, 70', icon: '💣' },
  mega: { rgb: '76, 201, 240', icon: '⚡' },
  gold: { rgb: '255, 216, 77', icon: '💰' },
};

// הצורות שאפשר לבחור לפצצת מגה: o היא לבנה כלשהי, b היא הפצצה
const MEGA_SHAPES = {
  row: { label: 'שורה ↔', test: (o, b) => o.r === b.r },
  col: { label: 'טור ↕', test: (o, b) => o.c === b.c },
  diag: { label: 'אלכסונים ✖', test: (o, b) => Math.abs(o.r - b.r) === Math.abs(o.c - b.c) },
  area: { label: 'אזור 3×3 ⬛', test: (o, b) => Math.abs(o.r - b.r) <= 1 && Math.abs(o.c - b.c) <= 1 },
};
const POINTS_PER_COIN = 2;
// קומבו: לפחות COMBO_MIN פגיעות בלבנים בפחות מ-COMBO_WINDOW מילישניות. גודל הקומבו הוא מספר הפגיעות בחלון
const COMBO_WINDOW = 3000;
const COMBO_MIN = 3;
const MAX_MULT = 5; // תקרה לכפל הניקוד בקומבו, כדי שלא ימלא את הארנק מהר מדי

// price: במטבעות, max: כמה פעמים אפשר לקנות (ללא max: בלי הגבלה)
const SKINS = ['#4cc9f0', '#ff5ca8', '#7ed957', '#ffd84d', '#b388ff', '#ff7b3d']; // צבעי המחבט והכדור

// שדרוג המחבט והכדור: מתחילים ב-20 מטבעות, וכל קנייה מייקרת את הבאה ב-5
const tieredPrice = (id) => 20 + 5 * (bought[id] || 0);
const MAX_TIER = 5; // הרמה הגבוהה ביותר של שדרוג המחבט והכדור

const UPGRADES = {
  mega: {
    icon: '🌟', cls: 'mega', max: 1, hideLevel: true,
    name: 'מגה שדרוג',
    desc: 'כל השדרוגים בחנות לרמה המקסימלית, מחבט וכדור ברמה 5, 3 רשתות ביטחון וחיים נוספים',
    price: 100,
    buy() {
      for (const [id, up] of Object.entries(UPGRADES)) {
        if (!up.max || id === 'mega') continue;
        while ((bought[id] || 0) < up.max) { bought[id] = (bought[id] || 0) + 1; up.buy(); } // מדלג על הקניות שכבר בוצעו
      }
      shield += 3;
      lives++;
      pierce += 10;
      if (UPGRADES.bomb.available()) UPGRADES.bomb.buy(); // לשדרוגים בלי רמות, קנייה אחת
    },
  },
  magnet: {
    icon: '🧲', cls: 'paddle', leveled: true, max: MAX_TIER,
    name: 'שדרוג מחבט',
    desc: 'זוהר חזק יותר, ומושך אליו את הכדור כמו מגנט חלש',
    get price() { return tieredPrice('magnet'); },
    buy() {},
  },
  homing: {
    icon: '🎯', cls: 'ball', leveled: true, max: MAX_TIER,
    name: 'שדרוג כדור',
    desc: 'זוהר חזק יותר, ופונה אל הלבנה הקרובה אליו',
    get price() { return tieredPrice('homing'); },
    buy() {},
  },
  skin: { icon: '🎨', name: 'צבע חדש', desc: 'משנה את צבע המחבט והכדור', price: 1, max: SKINS.length - 1, buy() {} },
  wide: { icon: '🏓', name: 'מחבט רחב', desc: 'המחבט מתרחב', price: 3, max: 4, buy() { paddle.w += 20; clampPaddle(); } },
  shield: { icon: '🛡️', name: 'רשת ביטחון', desc: 'מצילה את הכדור מנפילה, פעם אחת', price: 4, buy() { shield++; } },
  slow: { icon: '🐌', name: 'כדור איטי', desc: 'הכדור מאט ב-15%', price: 5, max: 3, buy() { baseSpeed *= 0.85; ball.vx *= 0.85; ball.vy *= 0.85; } },
  bomb: {
    icon: '💣',
    name: 'עוד פצצה',
    desc: 'לבנה אקראית הופכת לפצצה',
    price: 7,
    available: () => bricks.some(canBeBomb),
    buy() {
      const options = bricks.filter(canBeBomb);
      options[Math.floor(Math.random() * options.length)].bomb = true;
    },
  },
  fire: { icon: '🔥', name: 'כדור אש', desc: '10 הפגיעות הבאות חודרות דרך הלבנים', price: 8, buy() { pierce += 10; } },
  life: { icon: '❤️', name: 'חיים נוספים', desc: 'חיים אחד נוסף', price: 10, buy() { lives++; } },
};
const COLORS = ['#e94560', '#f67c5f', '#f2b179', '#edcf72', '#7ed957', '#4cc9f0'];

const paddle = { w: 90, h: 12, y: H - 30, x: 0 };
const ball = { r: 8, x: 0, y: 0, vx: 0, vy: 0 };
let bricks, score, lives, launched, state; // state: 'play' | 'won' | 'lost'
let paused = false;
let bonusCoins = 0;           // מטבעות מפצצות זהב, בנוסף למטבעות מהניקוד
let spent, bought, baseSpeed; // מטבעות שהוצאו, כמה פעמים נקנה כל שדרוג, מהירות שיגור
let level;                    // שלב נוכחי
let gameClock = 0;            // זמן משחק במילישניות, לא כולל השהיה וחנות
const hits = [];              // זמני הפגיעות האחרונות בלבנים, לחישוב קומבו
let comboBanner = null;       // הכיתוב הגדול באמצע המסך
let bestCombo = 0;            // הקומבו הגבוה ביותר שהוצג, נשאר בפינה עד שמגיעים לקומבו גבוה יותר

// הקומבו עובר לפינה רק כשהכיתוב הגדול נעלם, ורק אם הוא גבוה מהקודם
function recordCombo() {
  if (comboBanner) bestCombo = Math.max(bestCombo, comboBanner.n);
}
let pierce, shield;           // פגיעות חודרות שנשארו (כדור אש), רשתות ביטחון שנשארו
const skinColor = () => SKINS[bought.skin || 0];
let best = 0;
try { best = Number(localStorage.getItem('breakoutBest')) || 0; } catch {} // יש דפדפנים ואתרים שחוסמים שמירה
let left = false, right = false;

// ---------- צלילים ----------

let audio, musicGain, muted = false;
const SFX_BOOST = 3;   // הגברת האפקטים לעומת הווליום המקורי
const MUSIC_VOL = 0.12; // המוזיקה שקטה יותר מהאפקטים כדי שלא תבלע אותם

function ensureAudio() {
  if (!audio) {
    audio = new AudioContext();
    musicGain = audio.createGain();
    musicGain.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume();
}

// מנגן צליל אחד בזמן מסוים, ליעד שנבחר
function tone(freq, start, duration, type, volume, destination) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(destination);
  osc.start(start);
  osc.stop(start + duration);
}

function beep(freq, duration = 0.08, type = 'square', volume = 0.05) {
  if (muted) return;
  ensureAudio();
  tone(freq, audio.currentTime, duration, type, Math.min(volume * SFX_BOOST, 0.5), audio.destination);
}

// ---------- מוזיקת רקע ----------
// לולאה של ארבעה אקורדים (לה מינור, פה, דו, סול). בכל אקורד 8 צעדים: בס בצעדים הזוגיים ומלודיה בכל צעד
const CHORDS = [
  { bass: 110, notes: [220, 261.63, 329.63] },
  { bass: 87.31, notes: [174.61, 220, 261.63] },
  { bass: 130.81, notes: [261.63, 329.63, 392] },
  { bass: 98, notes: [196, 246.94, 293.66] },
];
const ARP = [0, 1, 2, 1, 0, 1, 2, 1];
const STEP = 0.2; // שניות לצעד
let musicTimer, musicStep = 0, nextNoteTime = 0;

function scheduleMusic() {
  if (nextNoteTime < audio.currentTime - 0.5) nextNoteTime = audio.currentTime; // אחרי שהלשונית הייתה ברקע, לא מנגנים פתאום הכל בבת אחת
  while (nextNoteTime < audio.currentTime + 0.3) {
    const chord = CHORDS[(musicStep >> 3) % CHORDS.length];
    const s = musicStep & 7;
    tone(chord.notes[ARP[s]] * 2, nextNoteTime, STEP * 0.9, 'square', 0.5, musicGain);
    if (s % 2 === 0) tone(chord.bass, nextNoteTime, STEP * 1.8, 'triangle', 1, musicGain);
    musicStep++;
    nextNoteTime += STEP;
  }
}

function startMusic() {
  ensureAudio();
  if (musicTimer) return;
  nextNoteTime = audio.currentTime + 0.1;
  musicTimer = setInterval(scheduleMusic, 100);
}

// דפדפנים מאפשרים קול רק אחרי פעולה של המשתמש, ולכן המוזיקה מתחילה בלחיצה או במקש הראשון
for (const eventName of ['pointerdown', 'keydown']) document.addEventListener(eventName, startMusic, { once: true });

const melody = (freqs) => freqs.forEach((f, i) => setTimeout(() => beep(f, 0.15, 'triangle', 0.08), i * 120));

// ---------- אפקטים ----------

const particles = [];
const popups = [];
const trail = [];
const stars = Array.from({ length: 40 }, () => ({
  x: Math.random() * W, y: Math.random() * H, speed: Math.random() * 0.4 + 0.1, size: Math.random() * 1.5 + 0.5,
}));
let shake = 0;

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 30, color });
  }
}

function updateEffects(step) {
  if (comboBanner && (comboBanner.life -= step) <= 0) { recordCombo(); comboBanner = null; }
  for (const p of particles) {
    p.x += p.vx * step;
    p.y += p.vy * step;
    p.vy += 0.15 * step;
    p.life -= step;
  }
  for (const t of popups) {
    t.y -= 0.8 * step;
    t.life -= step;
  }
  for (const list of [particles, popups]) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].life <= 0) list.splice(i, 1);
  }
  for (const s of stars) {
    s.y += s.speed * step;
    if (s.y > H) s.y = 0;
  }
  shake = Math.max(0, shake - 0.8 * step);
}

// ---------- משחק ----------

function buildBricks() {
  bricks = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      bricks.push({
        x: (W - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2 + c * (BRICK_W + BRICK_GAP),
        y: 50 + r * (BRICK_H + BRICK_GAP),
        color: COLORS[r],
        r, c,
      });
    }
  }
  const kinds = [...Array(BOMBS).fill('blast'), ...Array(MEGA_BOMBS).fill('mega'), ...Array(GOLD_BOMBS).fill('gold')];
  // פצצות לא יכולות להיות צמודות, ולפעמים הסידור האקראי נתקע לפני שכולן הונחו, ואז מנסים שוב
  for (let attempt = 0; attempt < 100; attempt++) {
    bricks.forEach((b) => { b.bomb = false; delete b.kind; });
    let placed = 0;
    for (const b of [...bricks].sort(() => Math.random() - 0.5)) {
      if (placed < kinds.length && canBeBomb(b)) { b.bomb = true; b.kind = kinds[placed++]; }
    }
    if (placed === kinds.length) break;
  }
}

// לבנה יכולה להפוך לפצצה רק אם אין פצצה בשמונה המשבצות שסביבה (גם באלכסון)
function canBeBomb(b) {
  return !b.dead && !b.bomb
    && !bricks.some((o) => o.bomb && !o.dead && Math.abs(o.r - b.r) <= 1 && Math.abs(o.c - b.c) <= 1);
}

function newGame() {
  buildBricks();
  score = 0;
  lives = 3;
  spent = 0;
  bonusCoins = 0;
  bought = {};
  baseSpeed = 5;
  level = 1;
  pierce = shield = 0;
  paddle.w = 90;
  state = 'play';
  particles.length = popups.length = megaQueue.length = 0;
  choice = lightning = null;
  megaScreen.hidden = true;
  comboBanner = null;
  bestCombo = 0;
  resetBall();
  showStats();
}

// שלב חדש: לוח חדש ומהיר יותר, וכל השאר (ניקוד, חיים, שדרוגים) נשמר
function nextLevel() {
  level++;
  baseSpeed = Math.min(9, baseSpeed * 1.1); // תקרה: כדור מהיר מדי עובר דרך לבנים
  buildBricks();
  state = 'play';
  resetBall();
  showStats();
}

function resetBall() {
  launched = false;
  hits.length = 0;
  recordCombo(); // איבוד חיים באמצע כיתוב לא מבטל את הקומבו שהושג
  comboBanner = null;
  trail.length = 0;
  paddle.x = (W - paddle.w) / 2;
}

function launch() {
  const angle = (Math.random() - 0.5) * 0.8; // כיוון התחלתי אקראי, קצת הצידה
  ball.vx = baseSpeed * Math.sin(angle);
  ball.vy = -baseSpeed * Math.cos(angle);
  launched = true;
}

const multiplier = () => (hits.length >= COMBO_MIN ? Math.min(hits.length, MAX_MULT) : 1);

// פצצה לוקחת איתה את כל הלבנים במשבצות 3 על 3 סביבה, ופצצה שנפגעת בפיצוץ מתפוצצת גם היא
function destroy(b) {
  if (b.dead) return;
  b.dead = true;
  score += multiplier();
  const mega = b.kind === 'mega';
  const gold = b.kind === 'gold';
  burst(b.x + BRICK_W / 2, b.y + BRICK_H / 2, b.bomb ? (mega ? '#4cc9f0' : gold ? '#ffd84d' : '#ff6b3d') : b.color, b.bomb ? 16 : 8);
  if (mega) { megaQueue.push(b); return; } // הפיצוץ קורה אחרי שהשחקן בוחר צורה
  if (gold) { // לבנה אחת מכל כיוון, ומטבעות בונוס
    bonusCoins += GOLD_BONUS;
    popups.push({ x: b.x + BRICK_W / 2, y: b.y, text: `‎+${GOLD_BONUS} 🪙`, life: 60 });
    shake = 6;
    melody([784, 1047, 1319]);
    for (const o of bricks) if (Math.abs(o.r - b.r) + Math.abs(o.c - b.c) <= 1) destroy(o);
    return;
  }
  if (b.bomb) {
    shake = 12;
    beep(80, 0.3, 'sawtooth', 0.12);
    for (const o of bricks) if (MEGA_SHAPES.area.test(o, b)) destroy(o);
  }
}

// ---------- בחירה בפצצת מגה ----------
// פצצות מגה שנהרסו מחכות בתור. המשחק נעצר, השחקן בוחר צורה, והלבנות שבצורה נהרסות
// (ואם ביניהן עוד פצצת מגה, היא נכנסת לתור ותגרום לעוד בחירה)
const megaQueue = [];
let choice = null;      // פצצת המגה שהשחקן בוחר עבורה עכשיו
let choiceHover = null; // הצורה שהעכבר עומד עליה, להצגת תצוגה מקדימה על הלוח
const megaScreen = document.getElementById('mega-screen');

document.getElementById('mega-options').innerHTML = Object.entries(MEGA_SHAPES).map(([key, shape], i) =>
  `<button data-shape="${key}">${i + 1} · ${shape.label}</button>`
).join('');

function openChoice() {
  choice = megaQueue[0];
  paused = true;
  megaScreen.hidden = false;
  beep(900, 0.15, 'triangle', 0.1);
}

function chooseShape(key) {
  if (!choice || !MEGA_SHAPES[key]) return;
  const bomb = choice;
  choice = choiceHover = null;
  megaQueue.shift();
  megaScreen.hidden = true;
  shake = 10;
  beep(700, 0.25, 'sawtooth', 0.1);
  if (key === 'col') { startLightning(bomb); return; } // המשחק ממשיך כשהברק מסיים
  for (const o of bricks) if (MEGA_SHAPES[key].test(o, bomb)) destroy(o);
  finishChoice();
}

// אחרי שהלבנות נהרסו: בחירה הבאה אם יש עוד פצצת מגה בתור, אחרת ממשיכים לשחק
function finishChoice() {
  showStats();
  if (megaQueue.length) openChoice();
  else paused = false;
}

// ברק: יורד מראש המסך לאורך הטור, וכל לבנה נהרסת ברגע שהוא מגיע אליה
let lightning = null;

function startLightning(bomb) {
  const targets = bricks.filter((o) => !o.dead && o.c === bomb.c).sort((a, b) => a.y - b.y);
  const end = Math.max(bomb.y, ...targets.map((o) => o.y)) + BRICK_H + 10;
  lightning = { x: bomb.x + BRICK_W / 2, head: 0, end, targets, flash: 10, fade: 12, hits: 0 };
  beep(1200, 0.15, 'sawtooth', 0.12);
}

function updateLightning(step) {
  const l = lightning;
  l.flash = Math.max(0, l.flash - step);
  if (l.head < l.end) {
    l.head = Math.min(l.end, l.head + 9 * step);
    for (const o of l.targets) {
      if (o.dead || o.y + BRICK_H / 2 > l.head) continue;
      destroy(o);
      beep(400 + 50 * l.hits++, 0.06, 'square');
      shake = Math.max(shake, 6);
    }
  } else if ((l.fade -= step) <= 0) {
    lightning = null;
    finishChoice();
  }
}

document.getElementById('mega-options').addEventListener('click', (e) => chooseShape(e.target.dataset.shape));
document.getElementById('mega-options').addEventListener('pointerover', (e) => { choiceHover = e.target.dataset.shape || null; });
document.getElementById('mega-options').addEventListener('pointerleave', () => { choiceHover = null; });

const coins = () => Math.floor(score / POINTS_PER_COIN) + bonusCoins - spent;

function showStats() {
  if (score > best) { // נשמר מיד, כדי שסגירת הדף באמצע משחק לא תמחק את השיא
    best = score;
    try { localStorage.setItem('breakoutBest', best); } catch {}
  }
  document.getElementById('score').textContent = score;
  document.getElementById('coins').textContent = coins();
  document.getElementById('lives').textContent = lives;
  document.getElementById('shop-coins').textContent = coins();
  for (const button of document.querySelectorAll('#shop-list button')) {
    const id = button.dataset.up;
    const up = UPGRADES[id];
    const owned = bought[id] || 0;
    const soldOut = up.max && owned >= up.max;
    const unavailable = up.available && !up.available();
    const missing = up.price - coins();
    // כוכביות לשדרוג מוגבל, וכמות לשדרוג שאפשר לקנות שוב ושוב
    document.getElementById('level-' + id).textContent = up.hideLevel ? ''
      : up.leveled ? `רמה ${owned}/${up.max}`
      : up.max ? '●'.repeat(owned) + '○'.repeat(up.max - owned)
      : owned ? '×' + owned : '';
    button.textContent = soldOut ? 'נקנה ✓' : unavailable ? 'לא זמין' : missing > 0 ? `חסר ${missing} 🪙` : `${up.price} 🪙`;
    button.disabled = state === 'lost' || missing > 0 || soldOut || unavailable;
    button.closest('li').classList.toggle('can', !button.disabled);
  }
}

document.getElementById('shop-list').innerHTML = Object.entries(UPGRADES).map(([id, up]) =>
  `<li class="${up.cls ? 'big ' + up.cls : ''}"><div class="icon">${up.icon}</div><b>${up.name}</b><small id="level-${id}"></small><span>${up.desc}</span><button data-up="${id}"></button></li>`
).join('');

document.getElementById('shop-list').addEventListener('click', (e) => {
  const id = e.target.dataset.up;
  if (!id || e.target.disabled || state === 'lost') return;
  spent += UPGRADES[id].price;
  bought[id] = (bought[id] || 0) + 1;
  UPGRADES[id].buy();
  melody([660, 880]);
  const card = e.target.closest('li');
  card.classList.add('flash');
  setTimeout(() => card.classList.remove('flash'), 600);
  e.target.blur(); // שהרווח לא יפעיל שוב את הכפתור
  showStats();
});

function clampPaddle() {
  paddle.x = Math.max(0, Math.min(W - paddle.w, paddle.x));
}

// מסובב את כיוון הכדור בלי לשנות את מהירותו
function turnBall(angle) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const a = Math.atan2(ball.vy, ball.vx) + angle;
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  // בלי זה ההכוונה יכולה להשטיח את הכדור לתנועה אופקית שלא נגמרת לעולם
  const min = speed * 0.35;
  if (Math.abs(ball.vy) < min) {
    ball.vy = ball.vy < 0 ? -min : min;
    ball.vx = Math.sign(ball.vx) * Math.sqrt(speed * speed - min * min);
  }
}

function steerBall(step) {
  // מחבט משודרג: כשהכדור יורד לעברו הוא נמשך קלות אל מרכז המחבט. ככל שהרמה גבוהה יותר
  // המגנט חזק יותר (0.003 רדיאן בפריים לכל רמה) והטווח שלו גדול יותר (מ-110 עד 150 פיקסלים).
  // המשיכה עדינה בכוונה: היא עוזרת קצת, ולא מנצחת במקום השחקן
  const magnet = bought.magnet || 0;
  if (magnet && ball.vy > 0 && ball.y < paddle.y && ball.y > paddle.y - (100 + 10 * magnet)) {
    const dx = paddle.x + paddle.w / 2 - ball.x;
    const pull = Math.sign(dx) * Math.min(Math.abs(dx) / paddle.w, 1);
    turnBall(-0.003 * magnet * pull * step); // בכיוון שיורד, זווית קטנה יותר היא ימינה
  }

  // כדור משודרג: מסתובב לאט לעבר מרכז הלבנה הקרובה אליו
  // רק בעלייה: כשהכדור יורד לכיוון המחבט הוא לא מתנגד לנפילה, ולכן עדיין צריך לתפוס אותו
  const homing = bought.homing || 0;
  if (!homing || ball.vy >= 0) return;
  let nearest, nearestDist = Infinity;
  for (const b of bricks) {
    if (b.dead) continue;
    const d = Math.hypot(b.x + BRICK_W / 2 - ball.x, b.y + BRICK_H / 2 - ball.y);
    if (d < nearestDist) { nearest = b; nearestDist = d; }
  }
  if (!nearest) return;
  const target = Math.atan2(nearest.y + BRICK_H / 2 - ball.y, nearest.x + BRICK_W / 2 - ball.x);
  let diff = target - Math.atan2(ball.vy, ball.vx);
  diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // לטווח שבין מינוס פאי לפאי
  const rate = 0.003 * homing * step; // כל רמה מסובבת את הכדור קצת יותר מהר, עד כ-50 מעלות בשנייה ברמה 5
  turnBall(Math.max(-rate, Math.min(rate, diff)));
}

function update(step) {
  gameClock += step * 16.67;
  while (hits.length && gameClock - hits[0] >= COMBO_WINDOW) hits.shift(); // פגיעה ישנה יוצאת מהחלון
  if (left) paddle.x -= 7 * step;
  if (right) paddle.x += 7 * step;
  clampPaddle();

  if (!launched) { // הכדור יושב על המחבט עד השיגור
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r;
    return;
  }

  steerBall(step);
  ball.x += ball.vx * step;
  ball.y += ball.vy * step;
  trail.push({ x: ball.x, y: ball.y });
  if (trail.length > 10) trail.shift();

  // קירות ותקרה
  let wall = false;
  if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); wall = true; }
  if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); wall = true; }
  if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); wall = true; }
  if (wall) beep(150, 0.05);

  // רשת ביטחון: מקפיצה את הכדור בחזרה במקום לאבד חיים
  if (shield > 0 && ball.vy > 0 && ball.y + ball.r >= H - 4) {
    shield--;
    ball.y = H - 4 - ball.r;
    ball.vy = -ball.vy;
    burst(ball.x, H - 4, skinColor(), 12);
    beep(520, 0.1, 'triangle', 0.08);
  }

  // נפל למטה
  if (ball.y > H + ball.r) {
    lives--;
    shake = 8;
    if (lives === 0) {
      state = 'lost';
      melody([330, 262, 196, 131]);
    } else {
      beep(110, 0.4, 'sawtooth', 0.1);
      resetBall();
    }
    showStats();
    return;
  }

  // מחבט: זווית ההקפצה תלויה במקום הפגיעה, וקצה המחבט נותן זווית חדה
  if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y + ball.r <= paddle.y + paddle.h + ball.vy * step
      && ball.x >= paddle.x - ball.r && ball.x <= paddle.x + paddle.w + ball.r) {
    const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2); // -1 עד 1
    const speed = Math.hypot(ball.vx, ball.vy);
    ball.vx = speed * Math.sin(hit * 1.05);
    ball.vy = -speed * Math.cos(hit * 1.05);
    beep(220, 0.06);
  }

  // לבנים: פוגעים רק באחת בכל פריים
  for (const b of bricks) {
    if (b.dead) continue;
    const nearX = Math.max(b.x, Math.min(ball.x, b.x + BRICK_W));
    const nearY = Math.max(b.y, Math.min(ball.y, b.y + BRICK_H));
    if (Math.hypot(ball.x - nearX, ball.y - nearY) > ball.r) continue;

    const before = score;
    hits.push(gameClock);
    if (hits.length >= COMBO_MIN) comboBanner = { n: hits.length, life: 60 };
    destroy(b);
    popups.push({ x: b.x + BRICK_W / 2, y: b.y, text: '‎+' + (score - before), life: 40 });
    beep(300 + Math.min(hits.length, 12) * 40, 0.06);
    showStats();
    if (pierce > 0) { pierce--; continue; } // כדור אש עובר דרך הלבנים בלי להישבר
    if (ball.x < b.x || ball.x > b.x + BRICK_W) ball.vx = -ball.vx; // פגיעה מהצד
    else ball.vy = -ball.vy;                                       // פגיעה מלמעלה או מלמטה
    const faster = Math.min(1.02, 9 / Math.hypot(ball.vx, ball.vy)); // מאיצים קצת, עד תקרה
    ball.vx *= faster;
    ball.vy *= faster;
    break;
  }

  if (megaQueue.length && !choice) { openChoice(); return; }

  if (!choice && bricks.every((b) => b.dead)) {
    state = 'won';
    melody([523, 659, 784, 1047]);
    showStats();
  }
}

function draw(now) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  ctx.fillStyle = '#fff';
  for (const s of stars) {
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(now / 400 + s.x);
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
  ctx.globalAlpha = 1;

  for (const b of bricks) {
    if (b.dead) continue;
    ctx.fillStyle = b.bomb ? '#222' : b.color;
    ctx.fillRect(b.x, b.y, BRICK_W, BRICK_H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'; // ברק בחלק העליון
    ctx.fillRect(b.x, b.y, BRICK_W, 6);
    if (b.bomb) {
      const alpha = 0.5 + 0.5 * Math.sin(now / 150); // מהבהבת
      const style = BOMB_STYLES[b.kind] || BOMB_STYLES.blast;
      ctx.strokeStyle = `rgba(${style.rgb}, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 1, b.y + 1, BRICK_W - 2, BRICK_H - 2);
      ctx.font = '16px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(style.icon, b.x + BRICK_W / 2, b.y + 16);
    }
  }

  if (lightning) {
    const l = lightning;
    if (l.flash > 0) { // הבזק לבן בתחילת המכה
      ctx.fillStyle = `rgba(255, 255, 255, ${l.flash / 20})`;
      ctx.fillRect(0, 0, W, H);
    }
    const points = [[l.x, 0]]; // קו שבור שמשתנה בכל פריים
    for (let y = 20; y < l.head; y += 20) points.push([l.x + (Math.random() - 0.5) * 20, y]);
    points.push([l.x, l.head]);
    ctx.globalAlpha = l.head < l.end ? 1 : Math.max(0, l.fade / 12);
    ctx.shadowColor = '#4cc9f0';
    ctx.shadowBlur = 25;
    ctx.lineJoin = 'round';
    for (const [width, color] of [[10, 'rgba(76, 201, 240, 0.5)'], [3, '#fff']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(l.x, l.head, 12, 0, Math.PI * 2); // נקודת המכה
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  if (choice) { // תצוגה מקדימה: הלבנות שיתפוצצו בצורה שהעכבר עומד עליה
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(choice.x - 2, choice.y - 2, BRICK_W + 4, BRICK_H + 4);
    for (const b of bricks) {
      if (b.dead || !choiceHover || !MEGA_SHAPES[choiceHover].test(b, choice)) continue;
      ctx.fillStyle = 'rgba(76, 201, 240, 0.7)';
      ctx.fillRect(b.x, b.y, BRICK_W, BRICK_H);
      ctx.strokeRect(b.x, b.y, BRICK_W, BRICK_H);
    }
  }

  const color = pierce > 0 ? '#ff6b3d' : skinColor(); // כדור אש כתום
  ctx.fillStyle = color;
  trail.forEach((p, i) => {
    ctx.globalAlpha = (i / trail.length) * 0.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ball.r * (i / trail.length), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  if (shield > 0) {
    ctx.fillStyle = skinColor();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 200);
    ctx.fillRect(0, H - 4, W, 3);
    ctx.globalAlpha = 1;
  }

  // שדרוג מחבט או כדור מגביר את הזוהר שלהם, והמחבט נצבע פעמיים כדי שהזוהר יהיה חזק יותר
  const glow = (level) => 15 + 9 * level; // 15 בלי שדרוג, ו-60 ברמה 5
  ctx.shadowColor = color;
  ctx.shadowBlur = glow(bought.magnet || 0);
  ctx.fillStyle = bought.skin ? skinColor() : '#eee';
  for (let i = 0; i <= Math.floor((bought.magnet || 0) / 2); i++) ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h); // עוד שכבת זוהר בכל שתי רמות
  ctx.shadowBlur = glow(bought.homing || 0);
  ctx.fillStyle = pierce > 0 ? color : '#eee';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  for (const p of particles) {
    ctx.globalAlpha = p.life / 30;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.font = 'bold 16px Arial';
  for (const t of popups) {
    ctx.globalAlpha = Math.min(1, t.life / 20);
    ctx.fillStyle = '#ffd84d';
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;

  ctx.font = '14px Arial';
  ctx.fillStyle = '#aab';
  ctx.textAlign = 'left';
  ctx.fillText('שלב ' + level, 8, H - 14);
  const powers = [pierce > 0 && `🔥 ${pierce}`, shield > 0 && `🛡️ ${shield}`].filter(Boolean).join('  ');
  if (powers) ctx.fillText(powers, 8, 22);
  if (bestCombo) { // הקומבו הגבוה ביותר, בקטן בפינה הימנית העליונה
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd84d';
    ctx.font = 'bold 16px Arial';
    ctx.fillText(`קומבו x${bestCombo}`, W - 8, 22);
  }
  ctx.restore();

  if (comboBanner) { // כיתוב גדול באמצע המסך: קופץ פנימה מגדול לגודל רגיל ודועך
    const age = 60 - comboBanner.life;
    const scale = 1 + Math.max(0, 1 - age / 10) * 0.5;
    ctx.save();
    ctx.translate(W / 2, H / 2 - 30);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, comboBanner.life / 20);
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px Arial';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillStyle = '#ffd84d';
    ctx.shadowColor = '#ff9f1c';
    ctx.shadowBlur = 20;
    ctx.strokeText(`קומבו x${comboBanner.n}`, 0, 0);
    ctx.fillText(`קומבו x${comboBanner.n}`, 0, 0);
    ctx.restore();
  }

  if ((state !== 'play' || !launched || paused) && !choice && !lightning) {
    ctx.fillStyle = 'rgba(22, 36, 71, 0.8)';
    ctx.fillRect(0, H / 2 - 50, W, 100);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px Arial';
    ctx.fillText(paused ? 'מושהה' : state === 'won' ? `שלב ${level} הושלם! 🎉` : state === 'lost' ? 'נגמרו החיים' : 'מוכנים?', W / 2, H / 2 - 5);
    ctx.font = '16px Arial';
    ctx.fillText(
      paused ? 'לחצו P או ▶ כדי להמשיך'
        : state === 'won' ? 'לחצו להמשך לשלב הבא'
        : state === 'lost' ? `ניקוד ${score} · שיא ${best} · לחצו לשחק שוב`
        : 'לחצו כדי לשגר',
      W / 2, H / 2 + 28);
  }
}

let last = performance.now();
function loop(now) {
  const step = Math.min(now - last, 32) / 16.67; // מנרמל למסכים של 60/120/144 הרץ
  last = now;
  if (musicGain) musicGain.gain.value = muted ? 0 : paused ? MUSIC_VOL / 3 : MUSIC_VOL; // שקטה יותר בהשהיה ובחנות
  if (!paused) {
    if (state === 'play') update(step);
    updateEffects(step);
  } else if (lightning) {
    updateEffects(step); // החלקיקים והרעידה ממשיכים בזמן שהברק יורד
  }
  if (lightning) updateLightning(step);
  draw(now);
  requestAnimationFrame(loop);
}

// שליטה
// החנות עוצרת את המשחק, וסגירתה מחזירה אותו למצב שהיה (מושהה או רץ)
const shopScreen = document.getElementById('shop-screen');
let pausedBeforeShop = false;

function toggleShop() {
  if (choice || lightning) return; // באמצע בחירה בפצצת מגה
  if (shopScreen.hidden) {
    if (state === 'lost') return;
    pausedBeforeShop = paused;
    paused = true;
    shopScreen.hidden = false;
    showStats();
  } else {
    paused = pausedBeforeShop;
    shopScreen.hidden = true;
  }
  document.activeElement.blur(); // שהרווח לא יפעיל שוב כפתור
}

function togglePause() {
  if (state !== 'play' || !shopScreen.hidden || choice || lightning) return;
  paused = !paused;
  document.getElementById('pause').textContent = paused ? '▶' : '⏸';
  document.getElementById('pause').blur(); // שהרווח לא יפעיל שוב את הכפתור
}

function toggleMute() {
  muted = !muted;
  document.getElementById('mute').textContent = muted ? '🔇' : '🔊';
  document.activeElement.blur();
}

function action() {
  if (paused) return;
  if (state === 'lost') newGame();
  else if (state === 'won') nextLevel();
  else if (!launched) launch();
}

canvas.addEventListener('pointerdown', (e) => { movePaddle(e); action(); }); // במגע: המחבט קופץ לאצבע לפני השיגור
document.getElementById('pause').addEventListener('click', togglePause);
document.getElementById('mute').addEventListener('click', toggleMute);
document.getElementById('open-shop').addEventListener('click', toggleShop);
document.getElementById('close-shop').addEventListener('click', toggleShop);

function movePaddle(e) {
  if (paused) return;
  const rect = canvas.getBoundingClientRect();
  paddle.x = (e.clientX - rect.left) * (W / rect.width) - paddle.w / 2;
  clampPaddle();
}
window.addEventListener('pointermove', movePaddle); // על החלון, כדי שהמחבט ימשיך לעקוב גם מחוץ ללוח

// יציאה מהחלון: משחררים מקשים תקועים. לשונית ברקע: משהים את המשחק והקול
window.addEventListener('blur', () => { left = right = false; });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { audio?.resume(); return; }
  if (launched && !paused) togglePause();
  audio?.suspend();
});

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; // לא חוטפים קיצורי דרך של הדפדפן כמו Ctrl+S
  if (e.repeat) { // מקש מוחזק לא חוזר על פעולות
    if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    return;
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') left = true;
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') right = true;
  else if (choice && /^Digit[1-4]$/.test(e.code)) chooseShape(Object.keys(MEGA_SHAPES)[e.code[5] - 1]);
  else if (e.code === 'Space') action();
  else if (e.code === 'KeyP') togglePause();
  else if (e.code === 'KeyS') toggleShop();
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'Escape' && !shopScreen.hidden) toggleShop();
  else return;
  e.preventDefault();
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') right = false;
});

newGame();
requestAnimationFrame(loop);
