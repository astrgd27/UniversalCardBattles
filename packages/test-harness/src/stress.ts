// Scale check: builds the full-size stress blueprint, times the compiler and the Workshop checks, and (with --out=file)
// writes it as a .maker.json the Workshop can open.
import { writeFileSync } from 'node:fs';
import { compileBlueprint, lint, stressBlueprint, balanceReport, economyIssues } from '#maker';

const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
let t = performance.now();
const bp = stressBlueprint();
const ms = () => { const d = Math.round(performance.now() - t); t = performance.now(); return d; };
const made = ms();
compileBlueprint(bp); const comp = ms();
const probs = lint(bp); const lt = ms();
balanceReport(bp); const bal = ms();
economyIssues(bp); const eco = ms();
console.log(`stress: ${bp.cards.length} cards, ${bp.keywords.length} keywords, ${bp.economy!.campaign!.encounters.length} battles · make ${made}ms, compile ${comp}ms, lint ${lt}ms (${probs.length} notes), balance ${bal}ms, economy ${eco}ms`);
if (out) writeFileSync(out, JSON.stringify(bp));
