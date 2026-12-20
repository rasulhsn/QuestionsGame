// Optional demonstration data: a sample class and reviewed mathematics questions.
import type { Collection, Difficulty, ParticipantGroup, Question, QuestionType } from '../types';
import { emptyQuestion } from '../engine/question';
import { colorFor } from '../lib/colors';
import { db } from './db';
import { safeWrite } from './repo';

export const DEMO_COLLECTION_ID = 'demo-collection-math';
export const DEMO_GROUP_ID = 'demo-group-6a';

const DEMO_NAMES = [
  'Aysel Məmmədova',
  'Kamran Əliyev',
  'Nərmin Həsənova',
  'Elvin Quliyev',
  'Leyla Hüseynova',
  'Murad İsmayılov',
  'Günel Rəhimova',
  'Tural Abbasov',
  'Səbinə Kərimova',
  'Orxan Nəsibov',
  'Zəhra Əhmədova',
  'Rauf Səfərov',
  'Fidan Mustafayeva',
  'Cavid Bağırov',
  'Ülviyyə Qasımova',
  'İlkin Rzayev',
];

interface DemoSpec {
  type: QuestionType;
  text: string;
  category: string;
  difficulty: Difficulty;
  options?: string[];
  correct?: number[];
  tf?: boolean;
  numeric?: string;
  tolerance?: number;
  unit?: string;
  textAnswers?: string[];
  math?: string;
  explanation?: string;
  hint?: string;
  partial?: boolean;
  noKey?: Question['noKeyMethod'];
  points?: number;
}

const SPECS: DemoSpec[] = [
  // Toplama və çıxma
  { type: 'single', text: '345 + 278 neçədir?', category: 'Toplama və çıxma', difficulty: 'easy', options: ['613', '623', '523', '633'], correct: [1] },
  { type: 'numeric', text: '1000 − 467 neçədir?', category: 'Toplama və çıxma', difficulty: 'easy', numeric: '533', hint: 'Əvvəlcə 1000-dən 400-ü çıxın.' },
  { type: 'numeric', text: 'Ən kiçik üçrəqəmli ədədlə ən böyük ikirəqəmli ədədin fərqi neçədir?', category: 'Toplama və çıxma', difficulty: 'medium', numeric: '1', explanation: '100 − 99 = 1.' },
  // Vurma və bölmə
  { type: 'single', text: '12 × 8 neçədir?', category: 'Vurma və bölmə', difficulty: 'easy', options: ['86', '92', '96', '108'], correct: [2] },
  { type: 'numeric', text: '15 × 8 neçədir?', category: 'Vurma və bölmə', difficulty: 'easy', numeric: '120' },
  { type: 'numeric', text: '144 : 12 neçədir?', category: 'Vurma və bölmə', difficulty: 'easy', numeric: '12' },
  { type: 'single', text: 'Hansı ədəd 7-yə qalıqsız bölünür?', category: 'Vurma və bölmə', difficulty: 'medium', options: ['54', '63', '75', '82'], correct: [1], explanation: '63 : 7 = 9.' },
  // Kəsrlər
  {
    type: 'single',
    text: 'Hesablayın: $\\frac{1}{2} + \\frac{1}{4}$',
    category: 'Kəsrlər',
    difficulty: 'medium',
    options: ['$\\frac{2}{6}$', '$\\frac{3}{4}$', '$\\frac{1}{6}$', '$\\frac{2}{4}$'],
    correct: [1],
    explanation: '$\\frac{1}{2} = \\frac{2}{4}$, buna görə $\\frac{2}{4} + \\frac{1}{4} = \\frac{3}{4}$.',
    hint: 'Kəsrləri ortaq məxrəcə gətirin.',
  },
  { type: 'numeric', text: '$\\frac{3}{5}$ kəsrini onluq kəsr şəklində yazın.', category: 'Kəsrlər', difficulty: 'medium', numeric: '0,6' },
  {
    type: 'truefalse',
    text: '$\\frac{2}{3}$ kəsri $\\frac{3}{4}$ kəsrindən böyükdür.',
    category: 'Kəsrlər',
    difficulty: 'medium',
    tf: false,
    explanation: '$\\frac{2}{3} = \\frac{8}{12}$, $\\frac{3}{4} = \\frac{9}{12}$. Deməli, $\\frac{2}{3} < \\frac{3}{4}$.',
  },
  {
    type: 'multiple',
    text: 'Hansı kəsrlər yarıma bərabərdir?',
    category: 'Kəsrlər',
    difficulty: 'medium',
    options: ['$\\frac{2}{4}$', '$\\frac{3}{6}$', '$\\frac{4}{6}$', '$\\frac{5}{10}$'],
    correct: [0, 1, 3],
    partial: true,
  },
  // Faizlər
  { type: 'numeric', text: '200 ədədinin 25%-i neçədir?', category: 'Faizlər', difficulty: 'easy', numeric: '50' },
  {
    type: 'single',
    text: 'Qiyməti 80 manat olan məhsula 10% endirim edildi. Yeni qiymət neçə manatdır?',
    category: 'Faizlər',
    difficulty: 'medium',
    options: ['70', '72', '78', '8'],
    correct: [1],
    explanation: '80-in 10%-i 8 manatdır: 80 − 8 = 72.',
  },
  { type: 'numeric', text: '40 nəfərlik sinifdə şagirdlərin 30%-i qızlardır. Sinifdə neçə qız var?', category: 'Faizlər', difficulty: 'medium', numeric: '12' },
  { type: 'open', text: 'Gündəlik həyatda faizlərdən harada istifadə olunur? İki nümunə deyin.', category: 'Faizlər', difficulty: 'medium' },
  // Tənliklər
  { type: 'numeric', text: '$x + 15 = 42$ tənliyini həll edin.', category: 'Tənliklər', difficulty: 'easy', numeric: '27' },
  { type: 'numeric', text: '$3x - 7 = 20$ tənliyini həll edin.', category: 'Tənliklər', difficulty: 'medium', numeric: '9', explanation: '$3x = 27$, deməli $x = 9$.' },
  { type: 'single', text: '$2(x + 3) = 18$ tənliyinin kökü hansıdır?', category: 'Tənliklər', difficulty: 'medium', options: ['6', '7,5', '9', '12'], correct: [0] },
  { type: 'single', text: '$\\frac{x}{4} = 5$ olarsa, $x$ neçədir?', category: 'Tənliklər', difficulty: 'easy', options: ['1,25', '9', '20', '4'], correct: [2] },
  {
    type: 'math',
    text: '$x^2 = 49$ tənliyinin köklərini yazın.',
    category: 'Tənliklər',
    difficulty: 'hard',
    math: 'x = \\pm 7',
    explanation: 'Həm $7^2$, həm də $(-7)^2$ 49-a bərabərdir.',
  },
  // Həndəsə
  { type: 'numeric', text: 'Üçbucağın daxili bucaqlarının cəmi neçə dərəcədir?', category: 'Həndəsə', difficulty: 'easy', numeric: '180', unit: '°' },
  { type: 'truefalse', text: 'Kvadratın bütün tərəfləri bərabərdir.', category: 'Həndəsə', difficulty: 'easy', tf: true },
  { type: 'numeric', text: 'Tərəfi 6 sm olan kvadratın sahəsi neçə kvadrat santimetrdir?', category: 'Həndəsə', difficulty: 'easy', numeric: '36', unit: 'sm²' },
  {
    type: 'single',
    text: 'Uzunluğu 8 sm, eni 5 sm olan düzbucaqlının perimetri neçə santimetrdir?',
    category: 'Həndəsə',
    difficulty: 'easy',
    options: ['13', '26', '40', '21'],
    correct: [1],
    explanation: '$P = 2 \\cdot (8 + 5) = 26$ sm.',
  },
  {
    type: 'numeric',
    text: 'Radiusu 5 sm olan çevrənin uzunluğunu tapın ($\\pi \\approx 3{,}14$).',
    category: 'Həndəsə',
    difficulty: 'hard',
    numeric: '31,4',
    tolerance: 0.1,
    unit: 'sm',
    explanation: '$C = 2\\pi r = 2 \\cdot 3{,}14 \\cdot 5 = 31{,}4$ sm.',
  },
  {
    type: 'numeric',
    text: 'Düzbucaqlı üçbucağın katetləri 3 sm və 4 sm-dir. Hipotenuz neçə santimetrdir?',
    category: 'Həndəsə',
    difficulty: 'medium',
    numeric: '5',
    unit: 'sm',
    explanation: '$\\sqrt{3^2 + 4^2} = \\sqrt{25} = 5$.',
  },
  {
    type: 'open',
    text: 'Pifaqor teoremini izah edin.',
    category: 'Həndəsə',
    difficulty: 'hard',
    explanation: 'Düzbucaqlı üçbucaqda hipotenuzun kvadratı katetlərin kvadratları cəminə bərabərdir: $c^2 = a^2 + b^2$.',
  },
  {
    type: 'truefalse',
    text: 'Hər bir romb kvadratdır.',
    category: 'Həndəsə',
    difficulty: 'medium',
    tf: false,
    explanation: 'Kvadrat rombun xüsusi halıdır, lakin hər romb kvadrat deyil: rombun bucaqları düz bucaq olmaya bilər.',
  },
  { type: 'text', text: 'Bütün bucaqları 90°-dən kiçik olan üçbucaq necə adlanır?', category: 'Həndəsə', difficulty: 'easy', textAnswers: ['İtibucaqlı üçbucaq', 'İtibucaqlı'] },
  // Qüvvət və köklər
  { type: 'numeric', text: 'Hesablayın: $3^2 + \\sqrt{81}$', category: 'Qüvvət və köklər', difficulty: 'easy', numeric: '18', explanation: '$9 + 9 = 18$.' },
  { type: 'single', text: '$2^5$ neçədir?', category: 'Qüvvət və köklər', difficulty: 'medium', options: ['10', '25', '32', '64'], correct: [2] },
  { type: 'numeric', text: '$\\sqrt{144}$ neçədir?', category: 'Qüvvət və köklər', difficulty: 'easy', numeric: '12' },
  { type: 'math', text: 'Sadələşdirin: $\\sqrt{50}$', category: 'Qüvvət və köklər', difficulty: 'expert', math: '5\\sqrt{2}', explanation: '$\\sqrt{50} = \\sqrt{25 \\cdot 2} = 5\\sqrt{2}$.' },
  { type: 'single', text: '$10^3$ ədədi neçə sıfırla yazılır?', category: 'Qüvvət və köklər', difficulty: 'easy', options: ['2', '3', '4', '10'], correct: [1] },
  // Məntiq
  { type: 'numeric', text: 'Ardıcıllığı davam etdirin: 2, 4, 8, 16, …', category: 'Məntiq', difficulty: 'easy', numeric: '32', hint: 'Hər ədəd əvvəlkinin iki mislidir.' },
  {
    type: 'single',
    text: 'Səbətdə 3 qırmızı və 5 yaşıl alma var. Baxmadan ən azı neçə alma götürmək lazımdır ki, aralarında mütləq iki eyni rəngli alma olsun?',
    category: 'Məntiq',
    difficulty: 'hard',
    options: ['2', '3', '4', '6'],
    correct: [1],
    explanation: 'İki rəng var: ən pis halda ilk iki alma fərqli rəngdə olar, üçüncü alma isə mütləq onlardan birinin rəngində olacaq.',
  },
  { type: 'text', text: 'Bazar ertəsindən saysaq, həftənin üçüncü günü hansıdır?', category: 'Məntiq', difficulty: 'easy', textAnswers: ['Çərşənbə'] },
  {
    type: 'multiple',
    text: 'Hansı ədədlər sadə ədədlərdir?',
    category: 'Məntiq',
    difficulty: 'hard',
    options: ['2', '9', '11', '15', '17', '21'],
    correct: [0, 2, 4],
    partial: true,
    explanation: '9 = 3 · 3, 15 = 3 · 5, 21 = 3 · 7 mürəkkəb ədədlərdir.',
  },
  {
    type: 'numeric',
    text: 'Sinifdə neçə şagird olduğunu təxmin edin və ən yaxın onluğa qədər yuvarlaqlaşdırın.',
    category: 'Məntiq',
    difficulty: 'easy',
    noKey: 'numeric',
  },
];

export function buildDemoQuestions(): Question[] {
  const now = Date.now();
  return SPECS.map((sp, i) => {
    const q = emptyQuestion(sp.type);
    q.id = `demo-q-${String(i + 1).padStart(2, '0')}`;
    q.text = sp.text;
    q.category = sp.category;
    q.difficulty = sp.difficulty;
    q.subject = 'Riyaziyyat';
    q.grade = '6';
    q.isDemo = true;
    q.collectionIds = [DEMO_COLLECTION_ID];
    q.createdAt = now - (SPECS.length - i) * 1000;
    q.updatedAt = q.createdAt;
    if (sp.options) q.options = sp.options.map((text, k) => ({ id: `${q.id}-o${k}`, text, correct: (sp.correct ?? []).includes(k) }));
    if (sp.tf !== undefined) q.tfAnswer = sp.tf;
    if (sp.numeric) q.numericAnswer = sp.numeric;
    if (sp.tolerance) q.numericTolerance = sp.tolerance;
    if (sp.unit) q.unit = sp.unit;
    if (sp.textAnswers) q.textAnswers = sp.textAnswers;
    if (sp.math) q.mathAnswer = sp.math;
    if (sp.explanation) q.explanation = sp.explanation;
    if (sp.hint) q.hint = sp.hint;
    if (sp.partial) q.partialScoring = true;
    if (sp.noKey) q.noKeyMethod = sp.noKey;
    if (sp.points) q.points = sp.points;
    return q;
  });
}

export function buildDemoGroup(): ParticipantGroup {
  const now = Date.now();
  return {
    id: DEMO_GROUP_ID,
    name: '6A sinfi (nümayiş)',
    participants: DEMO_NAMES.map((name, i) => ({ id: `demo-p-${i + 1}`, name, avatar: (i * 5) % 32, color: colorFor(i), absent: false })),
    teams: [],
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDemoCollection(): Collection {
  const now = Date.now();
  return {
    id: DEMO_COLLECTION_ID,
    name: 'Riyaziyyat — nümayiş sualları',
    description: 'Toplama, vurma, kəsrlər, faizlər, tənliklər, həndəsə, qüvvət və məntiq.',
    color: '#FFCA45',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };
}

export async function seedDemo(): Promise<void> {
  await safeWrite(() =>
    db.transaction('rw', db.questions, db.groups, db.collections, async () => {
      await db.collections.put(buildDemoCollection());
      await db.groups.put(buildDemoGroup());
      const qs = buildDemoQuestions();
      const existing = new Set((await db.questions.bulkGet(qs.map((q) => q.id))).filter(Boolean).map((q) => q!.id));
      await db.questions.bulkPut(qs.filter((q) => !existing.has(q.id)));
    }),
  );
}

export async function hasDemo(): Promise<boolean> {
  return (await db.collections.get(DEMO_COLLECTION_ID)) !== undefined;
}

/** Removes demo data only; personal questions, groups and sessions are untouched. */
export async function removeDemo(): Promise<void> {
  await safeWrite(() =>
    db.transaction('rw', [db.questions, db.groups, db.collections, db.sessions], async () => {
      await db.questions.filter((q) => !!q.isDemo).delete();
      await db.groups.filter((g) => !!g.isDemo).delete();
      await db.collections.filter((c) => !!c.isDemo).delete();
      await db.sessions.filter((s) => !!s.isDemo).delete();
      // personal questions that were added to the demo collection keep existing
      const linked = await db.questions.where('collectionIds').equals(DEMO_COLLECTION_ID).toArray();
      linked.forEach((q) => (q.collectionIds = q.collectionIds.filter((c) => c !== DEMO_COLLECTION_ID)));
      await db.questions.bulkPut(linked);
    }),
  );
}
