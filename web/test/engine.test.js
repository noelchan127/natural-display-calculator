// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Noel Chan
/* Regression tests for the calculator engine and the Solve tab's maths.
   Run from web/ after `npm ci`:  node test/engine.test.js
   Uses only Node's built-in modules plus the nerdamer package the app already bundles. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const WEB = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(WEB, 'src', 'index.html'), 'utf8');
const engine = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];

/* one context holding nerdamer, the engine and the non-UI half of solve.js, as in the app */
const ctx = { console, window: {}, setTimeout, require: undefined, module: undefined };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(WEB, 'node_modules', 'nerdamer', 'all.min.js'), 'utf8'), ctx);
vm.runInContext(engine.replace("if(typeof module!=='undefined') module.exports=", 'globalThis.__E='), ctx);
vm.runInContext(fs.readFileSync(path.join(WEB, 'src', 'solve.js'), 'utf8').replace("if(typeof module!=='undefined') module.exports=", 'globalThis.__S='), ctx);
const R = s => vm.runInContext(s, ctx);
const E = ctx.__E, Sv = ctx.__S;
R('getNJ(); PV="x";');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log('FAIL ' + name + '\n  got:  ' + JSON.stringify(got) + (typeof want === 'function' ? '' : '\n  want: ' + JSON.stringify(want))); }
}
const near = (want, tol = 1e-9) => got => typeof got === 'number' && Math.abs(got - want) <= tol * (1 + Math.abs(want));
const ev = x => { try { return E.evaluate(E.chars(x)); } catch (e) { return 'ERR:' + (e.kind || e.message); } };
const text = r => r.map(n => n.t === 'c' ? n.v : n.t === 'frac' ? '(' + text(n.a) + ')/(' + text(n.b) + ')' : n.t === 'sqrt' ? '√(' + text(n.a) + ')' : n.t === 'pow' ? '^(' + text(n.a) + ')' : '[' + n.t + ']').join('');
const shown = q => { const v = ev(q); return typeof v === 'string' ? v : text(E.valueRow(v, { exact: true, src: q })); };
function mode(o) { Object.assign(E.S, { ang: 'deg', cplx: false, fmt: 'norm' }, o); }

/* ---- results the deep test pass confirmed; keep them working ---- */
mode({});
check('nCr(50,25)', ev('nCr(50,25)'), 126410606437752);
check('nPr(10,3)', ev('nPr(10,3)'), 720);
check('0.5!', ev('0.5!'), near(Math.sqrt(Math.PI) / 2, 1e-12));
check('sin 45° exact', shown('sin(45)'), '(√(2))/(2)');
check('DMS rollover', text(E.dmsRow(1.9999999)), '2°0′0″');
check('DMS negative', text(E.dmsRow(-1.505)), '−1°30′18″');
check('integral of sin', E.integrateAny(Math.sin, 0, Math.PI), near(2));
check('lim sin(x)/x (rad)', (mode({ ang: 'rad' }), ev('lim(sin(x)/x,0)')), 1);
check('lim 1/x does not exist', ev('lim(1/x,0)'), 'ERR:math');
check('lim |x|/x does not exist', ev('lim(abs(x)/x,0)'), 'ERR:math');
check('lim 1/x² = ∞', ev('lim(1/x^2,0)'), Infinity);
check('lim sin(1/x) does not exist', ev('lim(sin(1/x),0)'), 'ERR:math');

/* ---- fixed in this round ---- */
// limits that approach slowly, like √h
mode({ ang: 'rad' });
check('lim √x at 0', ev('lim(sqrt(x),0)'), 0);
check('lim √x + 1 at 0', ev('lim(sqrt(x)+1,0)'), 1);
check('lim x^0.25 at 0', ev('lim(x^0.25,0)'), 0);
check('lim x·ln x at 0', ev('lim(x*ln(x),0)'), 0);
// complex rounding noise and π multiples
mode({ ang: 'rad', cplx: true });
check('e^(iπ)+1 = 0', ev('e^(iπ)+1'), 0);
check('e^(iπ/2) = i', ev('e^(iπ/2)'), { re: 0, im: 1 });
check('ln(−1) shows πi', shown('ln(-1)'), 'πi');
check('ln(i) shows π/2 i', shown('ln(i)'), '(π)/(2)i');
check('sinh(iπ) = 0', ev('sinh(iπ)'), 0);
check('(3+4i)/(1−2i)', ev('(3+4i)/(1-2i)'), v => v && Math.abs(v.re + 1) < 1e-12 && Math.abs(v.im - 2) < 1e-12);
// a matrix power of 2³¹ used to loop forever
mode({});
check('[[1,1],[0,1]]^(2^31)', ev('mat(2,2,1,1,0,1)^(2^31)'), { m: [[1, 2147483648], [0, 1]] });
check('identity^(2^40)', ev('mat(2,2,1,0,0,1)^(2^40)'), { m: [[1, 0], [0, 1]] });
check('matrix ^ −3', ev('mat(2,2,2,1,1,1)^(-3)'), { m: [[5, -8], [-8, 13]] });
check('overflowing matrix power is a Math error', ev('mat(2,2,2,0,0,2)^(2^31)'), 'ERR:math');
// equations true for every x used to list 12 made-up roots
check('x = x', shown('x=x'), 'true for every x');
check('2(x+1) = 2x+2', shown('2(x+1)=2x+2'), 'true for every x');
check('sin²x + cos²x = 1', shown('sin(x)^2+cos(x)^2=1'), 'true for every x');
check('2x+4 = 2x+5 has no solution', shown('2x+4=2x+5'), 'no real solution found');
check('x² = 4 still solved', ev('x^2=4').sol.length, 2);

/* ---- second round: hangs, overflow, display ---- */
mode({});
{ const t0 = Date.now(); check('nCr(10^12,10^11) overflows quickly', ev('nCr(10^12,10^11)'), 'ERR:math'); check('…in under a second', Date.now() - t0, ms => ms < 1000); }
{ const t0 = Date.now(); check('nPr(10^15,10^14) overflows quickly', ev('nPr(10^15,10^14)'), 'ERR:math'); check('…in under a second', Date.now() - t0, ms => ms < 1000); }
check('sum of a million terms still works', ev('sum(x,1,10^6)'), 500000500000);
{ const t0 = Date.now(); check('a billion-term nested sum stops with "too slow"', ev('sum(sum(x,1,1000),1,10^6)'), 'ERR:slow'); check('…after the time budget, not forever', Date.now() - t0, ms => ms < 6000); }
check('equation with a huge sum stops with "too slow"', ev('sum(x,1,10^6)=x'), 'ERR:slow');
check('after a slow one, normal sums work again', ev('sum(x,1,10)'), 55);
mode({ fmt: 'fix', digits: 2 });
check('FIX 2 of −0.0001 has no minus sign', text(E.decRow(-0.0001)), '0.00');
check('FIX 2 of −1.234', text(E.decRow(-1.234)), '−1.23');
mode({});

/* ---- Solve tab (non-UI parts of solve.js) ---- */
const steps = src => R('(()=>{ const s=[]; D(parseCAS(' + JSON.stringify(src) + '),"x",s); return s.map(o=>o.label); })()');
check('√(x−10) steps go outside-in', steps('sqrt(x-10)')[0], l => /Derivative of √/.test(l));
check('cube-root derivative has worked steps', steps('nroot(3,x)').length, n => n >= 1);
const stepsMatch = src => R('(()=>{ const s=[]; const m=D(parseCAS(' + JSON.stringify(src) + '),"x",s); return sameFn(m,parseCAS(NJ("diff(' + src + ',x)").toString()),"x"); })()');
for (const f of ['sqrt(x-10)', 'nroot(3,x^2+1)', 'x^2*sin(x)', '(x+1)/(x-1)', 'x^x', 'e^(2*x)*cos(3*x)', 'log10(x)', '1/(x^2+1)'])
  check('derivative steps verified: ' + f, stepsMatch(f), true);
check('cube root shown as a root, not nroot(…)', R('P(parseCAS("nroot(3,x)"))[0].t'), 'root');
check('cube root evaluates', R('evalAst(parseCAS("nroot(3,x)"),{x:-8})'), -2);
check('∫₀⁸ ∛x dx = 12', R('integrateAny(x=>evalAst(parseCAS("nroot(3,x)"),{x}),0,8)'), near(12));
check('∫ log₁₀ x dx has a closed form', R('NJ("integrate("+forInt("log10(x)")+",x)").toString()'), s => !/integrate/.test(s));
check('log10 rewrite keeps nesting', R('forInt("log10(log10(x)+1)")'), '(log((log(x)/log(10))+1)/log(10))');
check('sector over 360° rejected', (() => { try { Sv.GEO.sector.run({ r: 1, t: 400 }); return 'ok'; } catch (e) { return e.message; } })(), m => /360/.test(m));
check('full-circle sector allowed', Sv.GEO.sector.run({ r: 1, t: 360 }).out[0][1], near(2 * Math.PI));
// matrix fractions are exact BigInt: 6-decimal 3 × 3 determinants used to come out wrong past 2⁵³
check('exact 3×3 determinant of 6-decimal entries', R('(()=>{ const d=fdet([["0.123457","0.234561","0.345671"],["0.456781","0.567891","0.678912"],["0.789123","0.891234","0.912345"]].map(r=>r.map(parseCell))); return String(d.n)+"/"+String(d.d); })()'), '2992736694761181/1000000000000000000');
check('long fractions shown as decimals', R('fstr(fr(2992736694761181n,1000000000000000000n))'), '≈0.002992736695');
check('det of [[1/2,1/3],[1/4,1/5]]', R('fstr(fdet([["1/2","1/3"],["1/4","1/5"]].map(r=>r.map(parseCell))))'), '1/60');
check('matrix cells: −2.5, .5, 7., −3/4', R('["-2.5",".5","7.","−3/4"].map(x=>fstr(parseCell(x)))'), ['−5/2', '1/2', '7', '−3/4']);
check('matrix cells rejected: 3/0, abc, ., -', R('["3/0","abc",".","-"].map(parseCell)'), [null, null, null, null]);
check('row reduction still exact', R('rref([["2","1","-1","8"],["-3","-1","2","-11"],["-2","1","2","-3"]].map(r=>r.map(parseCell)),[]).M.map(r=>r.map(fstr))'), [['1', '0', '0', '2'], ['0', '1', '0', '3'], ['0', '0', '1', '−1']]);
check('isosceles triangle labels', Sv.GEO.iso.run({ a: 5, b: 6 }).triNames, ['a', 'a', 'b']);

// geometry accuracy and messages (Dec 2026 debug pass)
const geoErr = (id, v) => { try { Sv.GEO[id].run(v); return 'ok'; } catch (e) { return e.message; } };
const outOf = (r, name) => r.out.find(x => x[0] === name)[1];
check('thin triangle keeps its tiny angle (half-angle formula)', Sv.GEO.tri.run({ a: 1e-6, b: 1e6, c: 1e6 }).out[3][1], near(2 * Math.asin(5e-13) * 180 / Math.PI, 1e-9));
check('triAngle agrees with the cosine rule for 3-4-5', Sv.triAngle(5, 3, 4), near(90));
check('two sides and a tiny included angle', Sv.GEO.tri.run({ a: 1, b: 1, C: 1e-6 }).out[2][1], near(2 * Math.sin(1e-6 * Math.PI / 360), 1e-9));
check('segment area for a tiny angle (no cancellation)', outOf(Sv.GEO.sector.run({ r: 1, t: 1e-6 }), 'Segment area'), near(Math.pow(1e-6 * Math.PI / 180, 3) / 12, 1e-9));
check('very wide isosceles keeps its base angles', outOf(Sv.GEO.iso.run({ b: 10, h: 1e-9 }), 'Base angles'), near(Math.atan(2e-10) * 180 / Math.PI, 1e-9));
check('isosceles base too long: message gives the numbers', geoErr('iso', { a: 1, b: 5 }), m => /1 \+ 1 = 2/.test(m) && /less than 2/.test(m));
check('Pythagoras message names the leg that was entered', geoErr('pyth', { b: 5, c: 3 }), m => /leg b \(5\)/.test(m));
check('triangle sides message gives the numbers', geoErr('tri', { a: 1, b: 2, c: 5 }), m => /1 \+ 2 = 3/.test(m));
check('geometry input: numbers and fractions', ['2.5', '−4', '3/4', '1e3', ' 7 ', '.5'].map(Sv.geoNum), [2.5, -4, 0.75, 1000, 7, 0.5]);
check('geometry input: junk refused, not half-read', ['3abc', '1,5', '3/4/5', '−', 'abc', ''].map(Sv.geoNum).map(Number.isNaN), [true, true, true, true, true, true]);

// fixes from the Gemini review (Dec 2026)
check('full-circle sector: chord is exactly 0', outOf(Sv.GEO.sector.run({ r: 5, t: 360 }), 'Chord length'), 0);
check('geometry input: mixed numbers and spaced fractions', ['1 1/2', '−1 1/2', '3 / 4', '11/2'].map(Sv.geoNum), [1.5, -1.5, 0.75, 5.5]);
check('geometry input: spaces never merge numbers', ['1 000', '2 3'].map(Sv.geoNum).map(Number.isNaN), [true, true]);
check('geometry input: dividing by zero is named', (() => { try { Sv.geoNum('3/0'); return 'ok'; } catch (e) { return e.message; } })(), m => /0 underneath/.test(m));
check('obtuse angle not between the sides: needs the longest side', geoErr('tri', { a: 4.5, b: 5, A: 120 }), m => /longer than b \(5\)/.test(m));
check('obtuse angle not between the sides: valid case still solves', Sv.GEO.tri.run({ a: 6, b: 5, A: 120 }).out[5][1], near(180 - 120 - Math.asin(5 * Math.sin(Math.PI * 2 / 3) / 6) * 180 / Math.PI));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
