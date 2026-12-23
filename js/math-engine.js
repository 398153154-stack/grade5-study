// 人教版五年级上册 & 下册 数学自动出题与判题引擎（含动态 SVG 几何图）

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[rand(0, arr.length - 1)];
}

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

function lcm(a, b) {
  return Math.abs(a * b) / gcd(a, b);
}

function fmtNum(n, maxDec = 4) {
  return Number(n.toFixed(maxDec)).toString();
}

function simplifyFrac(num, den) {
  if (den < 0) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den);
  return { n: num / g, d: den / g };
}

function fracStr(n, d) {
  const s = simplifyFrac(n, d);
  if (s.d === 1) return String(s.n);
  return `${s.n}/${s.d}`;
}

export function checkMathAnswer(userRaw, question) {
  const raw = String(userRaw ?? '').trim().replace(/\s+/g, '').replace('，', '.');
  if (!raw) return false;

  if (question.inputType === 'choice') {
    return raw === String(question.answer).trim();
  }

  if (question.answerType === 'fraction') {
    // Expect exact rational match (prefer simplest form)
    const exp = simplifyFrac(question.ansFrac.n, question.ansFrac.d);
    if (raw.includes('/')) {
      const parts = raw.split('/');
      if (parts.length !== 2) return false;
      const un = Number(parts[0]);
      const ud = Number(parts[1]);
      if (!Number.isInteger(un) || !Number.isInteger(ud) || ud === 0) return false;
      const simp = simplifyFrac(un, ud);
      return simp.n === exp.n && simp.d === exp.d;
    }
    const num = Number(raw);
    if (Number.isNaN(num)) return false;
    return Math.abs(num - exp.n / exp.d) < 1e-6;
  }

  if (question.answerType === 'text') {
    return raw === String(question.answer).replace(/\s+/g, '');
  }

  // Numeric (decimal / int)
  const expected = Number(question.answer);
  const userNum = Number(raw);
  if (Number.isNaN(userNum)) return false;
  return Math.abs(userNum - expected) < 1e-6;
}

// ===== SVG Diagrams =====
function svgParallelogram(b, h) {
  return `<svg viewBox="0 0 280 150" width="280" height="150" xmlns="http://www.w3.org/2000/svg">
    <polygon points="65,30 235,30 195,115 25,115" fill="#DBEAFE" stroke="#2D5DA1" stroke-width="3" stroke-linejoin="round"/>
    <line x1="65" y1="30" x2="65" y2="115" stroke="#D97706" stroke-width="2.5" stroke-dasharray="6 5"/>
    <rect x="65" y="103" width="12" height="12" fill="none" stroke="#D97706" stroke-width="2"/>
    <text x="115" y="138" font-size="16" font-weight="700" fill="#1E4277" text-anchor="middle">底 = ${b} cm</text>
    <text x="108" y="78" font-size="15" font-weight="700" fill="#B45309">高 = ${h} cm</text>
  </svg>`;
}

function svgTriangle(b, h) {
  return `<svg viewBox="0 0 280 155" width="280" height="155" xmlns="http://www.w3.org/2000/svg">
    <polygon points="125,24 240,120 40,120" fill="#E8F4F0" stroke="#2F6F5E" stroke-width="3" stroke-linejoin="round"/>
    <line x1="125" y1="24" x2="125" y2="120" stroke="#D97706" stroke-width="2.5" stroke-dasharray="6 5"/>
    <rect x="125" y="108" width="12" height="12" fill="none" stroke="#D97706" stroke-width="2"/>
    <text x="140" y="144" font-size="16" font-weight="700" fill="#215144" text-anchor="middle">底 = ${b} cm</text>
    <text x="134" y="78" font-size="15" font-weight="700" fill="#B45309">高 = ${h} cm</text>
  </svg>`;
}

function svgTrapezoid(a, b, h) {
  return `<svg viewBox="0 0 290 160" width="290" height="160" xmlns="http://www.w3.org/2000/svg">
    <polygon points="85,34 205,34 250,120 40,120" fill="#FEF3C7" stroke="#D97706" stroke-width="3" stroke-linejoin="round"/>
    <line x1="85" y1="34" x2="85" y2="120" stroke="#2D5DA1" stroke-width="2.5" stroke-dasharray="6 5"/>
    <rect x="85" y="108" width="12" height="12" fill="none" stroke="#2D5DA1" stroke-width="2"/>
    <text x="145" y="25" font-size="15" font-weight="700" fill="#92400E" text-anchor="middle">上底 = ${a} cm</text>
    <text x="145" y="144" font-size="15" font-weight="700" fill="#92400E" text-anchor="middle">下底 = ${b} cm</text>
    <text x="93" y="82" font-size="15" font-weight="700" fill="#1E4277">高 = ${h} cm</text>
  </svg>`;
}

function svgCuboid(l, w, h, isCube = false) {
  const dx = 44;
  const dy = -26;
  const fx = 66, fy = 60, fw = 128, fh = isCube ? 80 : 68;
  return `<svg viewBox="0 0 290 175" width="290" height="175" xmlns="http://www.w3.org/2000/svg">
    <!-- Back hidden edges -->
    <line x1="${fx + dx}" y1="${fy + dy}" x2="${fx + dx}" y2="${fy + dy + fh}" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="5 4"/>
    <line x1="${fx}" y1="${fy + fh}" x2="${fx + dx}" y2="${fy + dy + fh}" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="5 4"/>
    <line x1="${fx + dx}" y1="${fy + dy + fh}" x2="${fx + dx + fw}" y2="${fy + dy + fh}" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="5 4"/>
    <!-- Faces -->
    <polygon points="${fx},${fy} ${fx + fw},${fy} ${fx + fw + dx},${fy + dy} ${fx + dx},${fy + dy}" fill="#DBEAFE" fill-opacity="0.7" stroke="#2D5DA1" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="${fx + fw},${fy} ${fx + fw + dx},${fy + dy} ${fx + fw + dx},${fy + dy + fh} ${fx + fw},${fy + fh}" fill="#BFDBFE" fill-opacity="0.8" stroke="#2D5DA1" stroke-width="2.6" stroke-linejoin="round"/>
    <rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="#EFF6FF" fill-opacity="0.85" stroke="#2D5DA1" stroke-width="2.6" stroke-linejoin="round"/>
    ${isCube
      ? `<text x="${fx + fw / 2}" y="${fy + fh + 22}" font-size="15" font-weight="700" fill="#1E4277" text-anchor="middle">棱长 = ${l} cm</text>`
      : `<text x="${fx + fw / 2}" y="${fy + fh + 22}" font-size="14" font-weight="700" fill="#1E4277" text-anchor="middle">长 = ${l} cm</text>
         <text x="${fx + fw + 28}" y="${fy + fh + 8}" font-size="14" font-weight="700" fill="#B45309">宽 = ${w}</text>
         <text x="${fx - 34}" y="${fy + fh / 2 + 5}" font-size="14" font-weight="700" fill="#215144">高=${h}</text>`
    }
  </svg>`;
}

// ===== Topic Definitions & Generators =====
export const MATH_TOPICS = [
  // ---------- 五年级上册 ----------
  {
    id: 'm5a-dec-mul',
    semester: '5a',
    unit: '第1单元',
    name: '小数乘法',
    desc: '小数乘整数、小数乘小数、简便运算（分配律）',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      if (mode === 1) {
        const a = rand(12, 85) / 10;
        const b = rand(2, 9);
        const ans = fmtNum(a * b);
        return {
          prompt: `${a} × ${b} = ?`,
          isExpr: true,
          answer: ans,
          hint: `先按整数计算 ${Math.round(a * 10)} × ${b} = ${Math.round(a * 10) * b}，再看因数共有 1 位小数，点上小数点。`,
          explanation: `${a} × ${b}：按整数算出 ${Math.round(a * 10) * b}，小数点向左移 1 位，得 ${ans}。`
        };
      }
      if (mode === 2) {
        const a = rand(11, 49) / 10;
        const b = rand(2, 25) / 10;
        const ans = fmtNum(a * b);
        return {
          prompt: `${a} × ${b} = ?`,
          isExpr: true,
          answer: ans,
          hint: `先算 ${Math.round(a * 10)} × ${Math.round(b * 10)}，再从积的右边起数出 2 位点上小数点（末尾有 0 要去掉）。`,
          explanation: `${Math.round(a * 10)} × ${Math.round(b * 10)} = ${Math.round(a * 10) * Math.round(b * 10)}，共有 2 位小数，结果是 ${ans}。`
        };
      }
      // 简便运算：2.5×4 / 1.25×8 / 分配律
      const pairs = [
        { k: 2.5, m: 4, c: rand(3, 9) * 1.1 },
        { k: 1.25, m: 8, c: rand(2, 7) * 0.5 },
        { k: 0.25, m: 4, c: rand(3, 18) }
      ];
      const p = pick(pairs);
      const ans = fmtNum(p.k * p.c * p.m);
      return {
        prompt: `用简便方法计算：\n${p.k} × ${fmtNum(p.c)} × ${p.m} = ?`,
        isExpr: true,
        answer: ans,
        hint: `先凑整！${p.k} × ${p.m} = ${fmtNum(p.k * p.m)}，再乘 ${fmtNum(p.c)}。`,
        explanation: `利用乘法交换律与结合律：(${p.k} × ${p.m}) × ${fmtNum(p.c)} = ${fmtNum(p.k * p.m)} × ${fmtNum(p.c)} = ${ans}。`
      };
    }
  },
  {
    id: 'm5a-dec-div',
    semester: '5a',
    unit: '第3单元',
    name: '小数除法',
    desc: '除数是整数/小数、商不变规律及实际应用',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      if (mode === 1) {
        const b = rand(2, 9);
        const q = rand(12, 65) / 10;
        const a = fmtNum(q * b);
        return {
          prompt: `${a} ÷ ${b} = ?`,
          isExpr: true,
          answer: fmtNum(q),
          hint: '按整数除法计算，商的小数点要和被除数的小数点对齐。',
          explanation: `${a} ÷ ${b} = ${fmtNum(q)}（验算：${fmtNum(q)} × ${b} = ${a}）。`
        };
      }
      if (mode === 2) {
        const b = rand(2, 15) / 10;
        const q = rand(4, 24);
        const a = fmtNum(b * q);
        return {
          prompt: `${a} ÷ ${b} = ?`,
          isExpr: true,
          answer: String(q),
          hint: `把除数和被除数的小数点同时向右移动 1 位，转化成整数除法：${fmtNum(Number(a) * 10)} ÷ ${fmtNum(b * 10)}。`,
          explanation: `根据商不变性质：${a} ÷ ${b} = ${fmtNum(Number(a) * 10)} ÷ ${fmtNum(b * 10)} = ${q}。`
        };
      }
      const price = pick([2.5, 3.2, 4.5, 1.5, 6.4]);
      const count = rand(3, 12);
      const total = fmtNum(price * count);
      return {
        prompt: `妈妈买了若干千克苹果，每千克 ${price} 元，一共付了 ${total} 元。妈妈买了多少千克苹果？`,
        unit: '千克',
        answer: String(count),
        hint: '数量 = 总价 ÷ 单价。',
        explanation: `${total} ÷ ${price} = ${count}（千克）。`
      };
    }
  },
  {
    id: 'm5a-equation',
    semester: '5a',
    unit: '第5单元',
    name: '简易方程',
    desc: '解一步/两步/含括号方程及简单列方程应用题',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      if (mode === 1) {
        const a = rand(2, 9);
        const x = rand(3, 18);
        const b = rand(4, 30);
        const op = pick(['+', '-']);
        const rhs = op === '+' ? a * x + b : a * x - b;
        return {
          prompt: `解方程：${a}x ${op} ${b} = ${rhs}\n求 x = ?`,
          isExpr: true,
          answer: String(x),
          hint: `先把 ${a}x 看作一个整体，两边同时${op === '+' ? '减' : '加'} ${b}。`,
          explanation: `${a}x ${op} ${b} = ${rhs}\n${a}x = ${a * x}\nx = ${a * x} ÷ ${a} = ${x}`
        };
      }
      if (mode === 2) {
        const a = rand(2, 6);
        const b = rand(1, 8);
        const x = rand(3, 14);
        const rhs = a * (x + b);
        return {
          prompt: `解方程：${a}(x + ${b}) = ${rhs}\n求 x = ?`,
          isExpr: true,
          answer: String(x),
          hint: `把 (x + ${b}) 看作一个整体，方程两边同时除以 ${a}。`,
          explanation: `${a}(x + ${b}) = ${rhs}\nx + ${b} = ${x + b}\nx = ${x + b} - ${b} = ${x}`
        };
      }
      const x = rand(10, 45);
      const k = pick([2, 3]);
      const add = rand(4, 15);
      const total = k * x + add;
      return {
        prompt: `学校科技组有女生 x 人，男生人数比女生的 ${k} 倍多 ${add} 人，男生有 ${total} 人。求女生有多少人？`,
        unit: '人',
        answer: String(x),
        hint: `等量关系：女生人数 × ${k} + ${add} = 男生人数。`,
        explanation: `列方程：${k}x + ${add} = ${total}\n${k}x = ${total - add}\nx = ${x}（人）`
      };
    }
  },
  {
    id: 'm5a-area',
    semester: '5a',
    unit: '第6单元',
    name: '多边形的面积',
    desc: '看图求平行四边形、三角形、梯形面积及逆向求高',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 4);
      if (mode === 1) {
        const b = rand(5, 16);
        const h = rand(4, 12);
        return {
          prompt: '求下面平行四边形的面积：',
          diagram: svgParallelogram(b, h),
          unit: 'cm²',
          answer: String(b * h),
          hint: '平行四边形面积 S = 底 × 高。',
          explanation: `S = ${b} × ${h} = ${b * h}（cm²）。`
        };
      }
      if (mode === 2) {
        const b = rand(3, 8) * 2;
        const h = rand(4, 13);
        return {
          prompt: '求下面三角形的面积：',
          diagram: svgTriangle(b, h),
          unit: 'cm²',
          answer: String((b * h) / 2),
          hint: '三角形面积 S = 底 × 高 ÷ 2（千万别忘了 ÷ 2！）。',
          explanation: `S = ${b} × ${h} ÷ 2 = ${(b * h) / 2}（cm²）。`
        };
      }
      if (mode === 3) {
        const a = rand(4, 10);
        const b = a + rand(2, 8);
        const h = rand(2, 6) * 2;
        return {
          prompt: '求下面梯形的面积：',
          diagram: svgTrapezoid(a, b, h),
          unit: 'cm²',
          answer: String(((a + b) * h) / 2),
          hint: '梯形面积 S = (上底 + 下底) × 高 ÷ 2。',
          explanation: `S = (${a} + ${b}) × ${h} ÷ 2 = ${a + b} × ${h} ÷ 2 = ${((a + b) * h) / 2}（cm²）。`
        };
      }
      // 逆求三角形的高
      const b = rand(5, 14);
      const h = rand(4, 10);
      const area = (b * h) / 2;
      return {
        prompt: `一个三角形的面积是 ${area} cm²，底是 ${b} cm，它的高是多少 cm？`,
        unit: 'cm',
        answer: String(h),
        hint: '高 = 面积 × 2 ÷ 底。',
        explanation: `h = ${area} × 2 ÷ ${b} = ${area * 2} ÷ ${b} = ${h}（cm）。`
      };
    }
  },
  {
    id: 'm5a-trees',
    semester: '5a',
    unit: '第7单元',
    name: '植树问题与可能性',
    desc: '两端都栽 / 只栽一端 / 两端不栽及数对与概率',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      const gap = pick([4, 5, 6, 8, 10]);
      const intervals = rand(6, 18);
      const len = gap * intervals;
      if (mode === 1) {
        return {
          prompt: `在一条全长 ${len} 米的小路一侧植树，每隔 ${gap} 米栽一棵（两端都栽），一共需要栽多少棵树？`,
          unit: '棵',
          answer: String(intervals + 1),
          hint: '两端都栽：棵数 = 间隔数 + 1。',
          explanation: `间隔数 = ${len} ÷ ${gap} = ${intervals}（个）；两端都栽，棵数 = ${intervals} + 1 = ${intervals + 1}（棵）。`
        };
      }
      if (mode === 2) {
        return {
          prompt: `两座楼房之间相距 ${len} 米，在小路一侧每隔 ${gap} 米摆一盆花（两端都不摆），一共要摆多少盆花？`,
          unit: '盆',
          answer: String(intervals - 1),
          hint: '两端都不栽：棵数 = 间隔数 - 1。',
          explanation: `间隔数 = ${len} ÷ ${gap} = ${intervals}（个）；两端都不摆，盆数 = ${intervals} - 1 = ${intervals - 1}（盆）。`
        };
      }
      return {
        prompt: `一个圆形花坛的周长是 ${len} 米，沿着边缘每隔 ${gap} 米装一盏灯，一共要装多少盏灯？`,
        unit: '盏',
        answer: String(intervals),
        hint: '封闭图形植树：棵数 = 间隔数。',
        explanation: `封闭图形的盏数等于间隔数：${len} ÷ ${gap} = ${intervals}（盏）。`
      };
    }
  },

  // ---------- 五年级下册 ----------
  {
    id: 'm5b-factor',
    semester: '5b',
    unit: '第2单元',
    name: '因数与倍数',
    desc: '2/3/5 倍数特征、质数合数、公因数与公倍数',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      if (mode === 1) {
        const pairs = [[12, 18], [16, 24], [15, 25], [18, 27], [20, 30], [14, 21], [24, 36], [10, 15]];
        const [a, b] = pick(pairs);
        const g = gcd(a, b);
        return {
          prompt: `求 ${a} 和 ${b} 的最大公因数：`,
          isExpr: true,
          answer: String(g),
          hint: '可以用列举法或短除法找出它们共同的因数中最大的一个。',
          explanation: `${a} 和 ${b} 的最大公因数是 ${g}（${a}÷${g}=${a / g}，${b}÷${g}=${b / g}，互质）。`
        };
      }
      if (mode === 2) {
        const pairs = [[4, 6], [6, 8], [6, 9], [8, 12], [5, 8], [9, 12], [10, 15], [4, 10]];
        const [a, b] = pick(pairs);
        const l = lcm(a, b);
        return {
          prompt: `求 ${a} 和 ${b} 的最小公倍数：`,
          isExpr: true,
          answer: String(l),
          hint: '先列出较大数的倍数，找到第一个同时是另一个数倍数的数。',
          explanation: `${a} 和 ${b} 的最小公倍数是 ${l}。`
        };
      }
      // 质数合数选择
      const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
      const comps = [9, 15, 21, 25, 27, 33, 39, 49, 51, 57];
      const p = pick(primes);
      const cs = [];
      while (cs.length < 3) {
        const c = pick(comps);
        if (!cs.includes(c)) cs.push(c);
      }
      const opts = [p, ...cs].sort((x, y) => x - y).map(String);
      return {
        prompt: '下面哪个数是质数？',
        inputType: 'choice',
        options: opts,
        answer: String(p),
        hint: '质数只有 1 和它本身两个因数；注意 9、15、21、27、51 都能被 3 整除！',
        explanation: `${p} 只有 1 和 ${p} 两个因数，是质数；其余三个数都是合数。`
      };
    }
  },
  {
    id: 'm5b-cube',
    semester: '5b',
    unit: '第3单元',
    name: '长方体和正方体',
    desc: '看图计算棱长总和、表面积和体积',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 3);
      if (mode === 1) {
        const a = rand(3, 9);
        const isVol = Math.random() < 0.5;
        return {
          prompt: isVol ? '求下面正方体的体积：' : '求下面正方体的表面积：',
          diagram: svgCuboid(a, a, a, true),
          unit: isVol ? 'cm³' : 'cm²',
          answer: String(isVol ? a * a * a : 6 * a * a),
          hint: isVol ? '正方体体积 V = 棱长 × 棱长 × 棱长。' : '正方体表面积 S = 棱长 × 棱长 × 6。',
          explanation: isVol
            ? `V = ${a} × ${a} × ${a} = ${a * a * a}（cm³）。`
            : `S = ${a} × ${a} × 6 = ${6 * a * a}（cm²）。`
        };
      }
      const l = rand(5, 12);
      const w = rand(3, 7);
      const h = rand(2, 6);
      if (mode === 2) {
        const s = 2 * (l * w + l * h + w * h);
        return {
          prompt: '求下面长方体的表面积：',
          diagram: svgCuboid(l, w, h, false),
          unit: 'cm²',
          answer: String(s),
          hint: 'S = (长×宽 + 长×高 + 宽×高) × 2。',
          explanation: `S = (${l}×${w} + ${l}×${h} + ${w}×${h}) × 2 = (${l * w} + ${l * h} + ${w * h}) × 2 = ${s}（cm²）。`
        };
      }
      const v = l * w * h;
      return {
        prompt: '求下面长方体的体积：',
        diagram: svgCuboid(l, w, h, false),
        unit: 'cm³',
        answer: String(v),
        hint: 'V = 长 × 宽 × 高。',
        explanation: `V = ${l} × ${w} × ${h} = ${v}（cm³）。`
      };
    }
  },
  {
    id: 'm5b-frac-prop',
    semester: '5b',
    unit: '第4单元',
    name: '分数的意义与互化',
    desc: '约分到最简分数、分数与小数互化',
    inputType: 'keypad',
    generate() {
      const mode = rand(1, 2);
      if (mode === 1) {
        const base = pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [3, 8], [5, 6], [5, 8], [4, 7]]);
        const k = rand(2, 6);
        const n = base[0] * k;
        const d = base[1] * k;
        return {
          prompt: `把 ${n}/${d} 约分成最简分数（用 / 输入，如 2/3）：`,
          isExpr: true,
          answerType: 'fraction',
          ansFrac: { n: base[0], d: base[1] },
          answer: `${base[0]}/${base[1]}`,
          hint: `分子和分母同时除以它们的最大公因数 ${k}。`,
          explanation: `${n}/${d} = (${n}÷${k}) / (${d}÷${k}) = ${base[0]}/${base[1]}。`
        };
      }
      const map = [
        { f: '1/2', d: '0.5' }, { f: '1/4', d: '0.25' }, { f: '3/4', d: '0.75' },
        { f: '1/5', d: '0.2' }, { f: '2/5', d: '0.4' }, { f: '3/5', d: '0.6' },
        { f: '4/5', d: '0.8' }, { f: '1/8', d: '0.125' }, { f: '3/8', d: '0.375' }
      ];
      const item = pick(map);
      return {
        prompt: `把分数 ${item.f} 化成小数：`,
        isExpr: true,
        answer: item.d,
        hint: '用分子除以分母，或熟记常用分小互化值。',
        explanation: `${item.f} = ${item.f.replace('/', ' ÷ ')} = ${item.d}。`
      };
    }
  },
  {
    id: 'm5b-frac-ops',
    semester: '5b',
    unit: '第6单元',
    name: '分数的加法和减法',
    desc: '同分母 / 异分母分数加减（用 / 输入最简分数）',
    inputType: 'keypad',
    generate() {
      const dens = pick([[2, 4], [2, 3], [3, 4], [3, 6], [4, 6], [2, 5], [4, 8], [3, 5], [5, 10]]);
      const d1 = dens[0];
      const d2 = dens[1];
      const n1 = rand(1, d1 - 1);
      const n2 = rand(1, d2 - 1);
      const isAdd = (n1 / d1 >= n2 / d2) ? Math.random() < 0.65 : true;
      const common = lcm(d1, d2);
      const num1 = n1 * (common / d1);
      const num2 = n2 * (common / d2);
      const resN = isAdd ? num1 + num2 : num1 - num2;
      const simp = simplifyFrac(resN, common);
      const op = isAdd ? '+' : '-';
      const ans = fracStr(resN, common);
      return {
        prompt: `计算（结果填最简分数，如 3/4）：\n${n1}/${d1} ${op} ${n2}/${d2} = ?`,
        isExpr: true,
        answerType: 'fraction',
        ansFrac: simp,
        answer: ans,
        hint: `先通分，公分母是 ${common}：${num1}/${common} ${op} ${num2}/${common}。`,
        explanation: `${n1}/${d1} ${op} ${n2}/${d2} = ${num1}/${common} ${op} ${num2}/${common} = ${resN}/${common}${ans !== `${resN}/${common}` ? ` = ${ans}` : ''}。`
      };
    }
  }
];

export function generateSession(topicId, count = 8) {
  const topic = MATH_TOPICS.find((t) => t.id === topicId);
  if (!topic) return [];
  const items = [];
  for (let i = 0; i < count; i++) {
    const q = topic.generate();
    items.push({
      subject: 'math',
      topicId: topic.id,
      topicName: topic.name,
      inputType: q.inputType || topic.inputType || 'keypad',
      answerType: q.answerType || 'number',
      ...q
    });
  }
  return items;
}

export function generateFinalMix(semester = '5a', count = 10) {
  const pool = MATH_TOPICS.filter((t) => semester === 'all' || t.semester === semester);
  const items = [];
  for (let i = 0; i < count; i++) {
    const t = pool[i % pool.length];
    const q = t.generate();
    items.push({
      subject: 'math',
      topicId: t.id,
      topicName: t.name,
      inputType: q.inputType || t.inputType || 'keypad',
      answerType: q.answerType || 'number',
      ...q
    });
  }
  // Shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const j = rand(0, i);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
