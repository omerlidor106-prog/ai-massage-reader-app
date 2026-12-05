// The words used to read formulas aloud, in Hebrew and in English.
// To change how something is pronounced, this is the only file to edit.

export const WORDS = {
  he: {
    plus: 'ועוד', unaryPlus: 'פלוס', minus: 'פחות', unaryMinus: 'מינוס', times: 'כפול', div: 'חלקי',
    eq: 'שווה', neq: 'לא שווה', lt: 'קטן מאשר', gt: 'גדול מאשר', le: 'קטן שווה', ge: 'גדול שווה',
    approx: 'בערך שווה', pm: 'פלוס מינוס', mp: 'מינוס פלוס', equiv: 'זהה', sim: 'דומה', propto: 'פרופורציוני',
    to: 'שואף אל', implies: 'גורר', iff: 'אם ורק אם', infty: 'אינסוף', partial: 'דל', nabla: 'נבלה',
    dots: 'וכן הלאה', factorial: 'עצרת', percent: 'אחוז', degree: 'מעלות', prime: 'פריים', star: 'כוכבית',
    in: 'שייך', notin: 'לא שייך', angle: 'זווית', perp: 'מאונך', parallel: 'מקביל', abs: 'הערך המוחלט של',
    norm: 'הנורמה של', of: 'של', openParen: 'פותח סוגריים', closeParen: 'סוגר סוגריים', and: 'ו',
    squared: 'בריבוע', cubed: 'בשלישית', power: 'בחזקת', endPower: 'סוף חזקה',
    over: 'חלקי', fracStart: 'שבר: במונה', fracMid: 'ובמכנה', fracEnd: 'סוף שבר',
    sqrt: 'שורש של', cbrt: 'שורש שלישי של', nthRootA: 'שורש מסדר', nthRootB: 'של', endRoot: 'סוף שורש',
    vec: (x) => `וקטור ${x}`, hat: (x) => `${x} כובע`, bar: (x) => `${x} בר`, dot: (x) => `${x} נקודה`,
    ddot: (x) => `${x} שתי נקודות`, tilde: (x) => `${x} טילדה`,
    sum: 'הסכום', prod: 'המכפלה', int: 'האינטגרל', oint: 'האינטגרל המסלולי', lim: 'הגבול',
    from: 'עבור', fromInt: 'מהגבול', upTo: 'עד', when: 'כאשר', ofBig: 'של',
    binom: (n, k) => `${n} מעל ${k}`, cdot: 'כפול', micro: 'מיקרו',
  },
  en: {
    plus: 'plus', unaryPlus: 'plus', minus: 'minus', unaryMinus: 'minus', times: 'times', div: 'divided by',
    eq: 'equals', neq: 'is not equal to', lt: 'is less than', gt: 'is greater than', le: 'is less than or equal to',
    ge: 'is greater than or equal to', approx: 'is approximately', pm: 'plus or minus', mp: 'minus or plus',
    equiv: 'is equivalent to', sim: 'is similar to', propto: 'is proportional to', to: 'approaches',
    implies: 'implies', iff: 'if and only if', infty: 'infinity', partial: 'partial', nabla: 'nabla',
    dots: 'and so on', factorial: 'factorial', percent: 'percent', degree: 'degrees', prime: 'prime', star: 'star',
    in: 'in', notin: 'not in', angle: 'angle', perp: 'is perpendicular to', parallel: 'is parallel to',
    abs: 'the absolute value of', norm: 'the norm of', of: 'of', openParen: 'open paren', closeParen: 'close paren',
    and: 'and', squared: 'squared', cubed: 'cubed', power: 'to the power of', endPower: 'end power',
    over: 'over', fracStart: 'the fraction', fracMid: 'over', fracEnd: 'end fraction',
    sqrt: 'the square root of', cbrt: 'the cube root of', nthRootA: 'the root of order', nthRootB: 'of', endRoot: 'end root',
    vec: (x) => `vector ${x}`, hat: (x) => `${x} hat`, bar: (x) => `${x} bar`, dot: (x) => `${x} dot`,
    ddot: (x) => `${x} double dot`, tilde: (x) => `${x} tilde`,
    sum: 'the sum', prod: 'the product', int: 'the integral', oint: 'the contour integral', lim: 'the limit',
    from: 'from', fromInt: 'from', upTo: 'to', when: 'as', ofBig: 'of',
    binom: (n, k) => `${n} choose ${k}`, cdot: 'times', micro: 'micro',
  },
};

/** Latin letters spelled so that a Hebrew voice says them right. */
export const HE_LETTERS = {
  a: 'אֵיי', b: 'בִּי', c: 'סִי', d: 'דִי', e: 'אִי', f: 'אֶף', g: "ג'י", h: "אֵייץ'", i: 'אַיי', j: "ג'יי",
  k: 'קֵיי', l: 'אֶל', m: 'אֶם', n: 'אֶן', o: 'אוֹ', p: 'פִּי', q: 'קְיוּ', r: 'אַר', s: 'אֶס', t: 'טִי',
  u: 'יוּ', v: 'וִי', w: 'דַאבֶּל יוּ', x: 'אִיקְס', y: 'וַוי', z: 'זֶד',
};

/** English letters that an English voice may misread when they stand alone. */
export const EN_LETTERS = { a: 'ay', A: 'ay', I: 'eye' };

export const GREEK = {
  alpha: ['אַלְפָא', 'alpha'], beta: ['בֵּטָא', 'beta'], gamma: ['גַמָא', 'gamma'], delta: ['דֶלְתָא', 'delta'],
  epsilon: ['אֶפְּסִילוֹן', 'epsilon'], varepsilon: ['אֶפְּסִילוֹן', 'epsilon'], zeta: ['זֵטָא', 'zeta'],
  eta: ['אֵטָא', 'eta'], theta: ['תֵטָא', 'theta'], vartheta: ['תֵטָא', 'theta'], iota: ['יוֹטָה', 'iota'],
  kappa: ['קַאפָּא', 'kappa'], lambda: ['לַמְדָא', 'lambda'], mu: ['מְיוּ', 'mu'], nu: ['נְיוּ', 'nu'],
  xi: ['קְסִי', 'xi'], pi: ['פַּאי', 'pi'], varpi: ['פַּאי', 'pi'], rho: ['רוֹ', 'rho'], varrho: ['רוֹ', 'rho'],
  sigma: ['סִיגְמָא', 'sigma'], varsigma: ['סִיגְמָא', 'sigma'], tau: ['טַאוּ', 'tau'], upsilon: ['אִיפְּסִילוֹן', 'upsilon'],
  phi: ['פִי', 'phi'], varphi: ['פִי', 'phi'], chi: ['כִי', 'chi'], psi: ['פְּסִי', 'psi'], omega: ['אוֹמֶגָה', 'omega'],
  hbar: ["אֵייץ' בר", 'h bar'], ell: ['אֶל', 'ell'],
};

export const FUNCS = {
  sin: ['סינוס', 'sine'], cos: ['קוסינוס', 'cosine'], tan: ['טנגנס', 'tangent'], cot: ['קוטנגנס', 'cotangent'],
  sec: ['סקנס', 'secant'], csc: ['קוסקנס', 'cosecant'], arcsin: ['ארקסינוס', 'arc sine'], arccos: ['ארקקוסינוס', 'arc cosine'],
  arctan: ['ארקטנגנס', 'arc tangent'], sinh: ['סינוס היפרבולי', 'hyperbolic sine'], cosh: ['קוסינוס היפרבולי', 'hyperbolic cosine'],
  tanh: ['טנגנס היפרבולי', 'hyperbolic tangent'], log: ['לוג', 'log'], ln: ['לן', 'natural log'], lg: ['לוג', 'log'],
  exp: ['אקספוננט', 'exponential'], max: ['מקסימום', 'max'], min: ['מינימום', 'min'], det: ['דטרמיננטה', 'determinant'],
  gcd: ['מחלק משותף מרבי', 'gcd'], sgn: ['סימן', 'sign'], sup: ['סופרמום', 'supremum'], inf: ['אינפימום', 'infimum'],
};

/** Symbol commands and characters mapped to WORDS keys. */
export const SYMBOLS = {
  times: 'times', cdot: 'cdot', div: 'div', pm: 'pm', mp: 'mp', neq: 'neq', ne: 'neq', le: 'le', leq: 'le',
  leqslant: 'le', ge: 'ge', geq: 'ge', geqslant: 'ge', lt: 'lt', gt: 'gt', approx: 'approx', simeq: 'approx',
  equiv: 'equiv', sim: 'sim', propto: 'propto', to: 'to', rightarrow: 'to', longrightarrow: 'to', mapsto: 'to',
  Rightarrow: 'implies', implies: 'implies', Longrightarrow: 'implies', Leftrightarrow: 'iff', iff: 'iff',
  infty: 'infty', partial: 'partial', nabla: 'nabla', dots: 'dots', ldots: 'dots', cdots: 'dots', vdots: 'dots',
  circ: 'degree', degree: 'degree', prime: 'prime', in: 'in', notin: 'notin', angle: 'angle', perp: 'perp',
  parallel: 'parallel', ast: 'star', star: 'star',
  '+': 'plus', '-': 'minus', '−': 'minus', '=': 'eq', '<': 'lt', '>': 'gt', '×': 'times', '·': 'cdot', '÷': 'div',
  '±': 'pm', '≤': 'le', '≥': 'ge', '≈': 'approx', '≠': 'neq', '→': 'to', '∞': 'infty', '/': 'over', '!': 'factorial',
  '%': 'percent', '*': 'star', '°': 'degree', '∂': 'partial', '∇': 'nabla', '…': 'dots', '⇒': 'implies', '∈': 'in',
};

/** Physical units that appear inside \text{...}, with SI prefixes. */
export const UNITS = {
  J: ['ג׳אול', 'joules'], C: ['קולון', 'coulombs'], V: ['וולט', 'volts'], N: ['ניוטון', 'newtons'], m: ['מטר', 'meters'],
  s: ['שניות', 'seconds'], kg: ['קילוגרם', 'kilograms'], g: ['גרם', 'grams'], A: ['אמפר', 'amperes'], W: ['ואט', 'watts'],
  Ω: ['אוהם', 'ohms'], F: ['פאראד', 'farads'], T: ['טסלה', 'teslas'], Hz: ['הרץ', 'hertz'], K: ['קלווין', 'kelvin'],
  eV: ['אלקטרון וולט', 'electron volts'], Pa: ['פסקל', 'pascals'], L: ['ליטר', 'liters'], mol: ['מול', 'moles'],
  h: ['שעות', 'hours'], min: ['דקות', 'minutes'], rad: ['רדיאנים', 'radians'],
};
export const UNIT_PREFIX = {
  n: ['ננו', 'nano'], μ: ['מיקרו', 'micro'], u: ['מיקרו', 'micro'], m: ['מילי', 'milli'], c: ['סנטי', 'centi'],
  k: ['קילו', 'kilo'], M: ['מגה', 'mega'], G: ['גיגה', 'giga'], p: ['פיקו', 'pico'],
};

// Short words written as labels under or above a letter, as in W^{ext}, F_{net}, v_{max}.
// Read as a word in the formula's own language, so the voice does not switch mid-formula.
export const LABELS = {
  ext: ['חיצוני', 'external'], int: ['פנימי', 'internal'], el: ['חשמלי', 'electric'],
  net: ['נטו', 'net'], max: ['מקסימום', 'max'], min: ['מינימום', 'min'],
  tot: ['כולל', 'total'], total: ['כולל', 'total'], avg: ['ממוצע', 'average'], av: ['ממוצע', 'average'],
  in: ['אִין', 'in'], out: ['אָאוּט', 'out'], // said as the English word, in the Hebrew voice
  kin: ['קינטי', 'kinetic'], pot: ['פוטנציאלי', 'potential'],
  eq: ['שקול', 'equivalent'], eff: ['אפקטיבי', 'effective'], app: ['מופעל', 'applied'],
  grav: ['כבידה', 'gravity'], fr: ['חיכוך', 'friction'], fric: ['חיכוך', 'friction'],
  sp: ['קפיץ', 'spring'], spring: ['קפיץ', 'spring'], cm: ['מרכז מסה', 'center of mass'],
  rel: ['יחסי', 'relative'], th: ['תרמי', 'thermal'], mech: ['מכני', 'mechanical'],
  nc: ['לא משמרי', 'non-conservative'], ind: ['מושרה', 'induced'],
};
