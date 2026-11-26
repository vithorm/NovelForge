const PORTUGUESE_TRY_CHARS = 'aesionrtolcdugmphbyfvkwjqxzáàãâéêíóõôúüç';
const MAP_GROUPS = ['aáãâà', 'eéê', 'ií', 'oóõô', 'uúü', 'cç'];
function compileCondition(cond, isPrefix) {
    if (!cond || cond === '.')
        return null;
    try {
        return new RegExp(isPrefix ? `^${cond}` : `${cond}$`);
    }
    catch {
        return null;
    }
}
function matchesCondition(stem, rule, isPrefix) {
    if (!rule.condPattern || rule.condPattern === '.')
        return true;
    if (!rule.condRegex) {
        rule.condRegex = compileCondition(rule.condPattern, isPrefix);
    }
    if (!rule.condRegex)
        return true;
    return rule.condRegex.test(stem);
}
/**
 * Fast, low-memory Portuguese Hunspell (VERO) spellchecker.
 * Indexes dictionary-pt (.dic + .aff) with lazy reverse-affix matching instead of
 * eagerly expanding 27,000+ affix rules, loading in ~180ms with ~40MB RSS.
 */
export class FastPtSpellChecker {
    stemFlags = new Map();
    stemFlagsLower = new Map();
    sfxByAdd = new Map();
    pfxByAdd = new Map();
    repRules = [];
    correctCache = new Map();
    maxSfxLen = 0;
    maxPfxLen = 0;
    constructor(affText, dicText) {
        this.parseDic(dicText);
        this.parseAff(affText);
    }
    parseDic(dicText) {
        const lines = dicText.split(/\r?\n/);
        // First line in Hunspell .dic is entry count
        const startIdx = /^\d+$/.test((lines[0] || '').trim()) ? 1 : 0;
        for (let i = startIdx; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line)
                continue;
            const slashIdx = line.indexOf('/');
            const word = slashIdx === -1 ? line : line.slice(0, slashIdx);
            const flags = slashIdx === -1 ? '' : line.slice(slashIdx + 1);
            if (!word)
                continue;
            const prev = this.stemFlags.get(word);
            this.stemFlags.set(word, prev ? prev + flags : flags);
            const lower = word.toLowerCase();
            if (lower !== word || !this.stemFlagsLower.has(lower)) {
                const prevLow = this.stemFlagsLower.get(lower);
                this.stemFlagsLower.set(lower, prevLow ? prevLow + flags : flags);
            }
        }
    }
    parseAff(affText) {
        const lines = affText.split(/\r?\n/);
        const crossMap = new Map();
        for (let i = 0; i < lines.length; i++) {
            const raw = lines[i].trim();
            if (!raw || raw.startsWith('#'))
                continue;
            const parts = raw.split(/\s+/);
            const cmd = parts[0];
            if (cmd === 'REP' && parts.length >= 3) {
                const from = parts[1] === '_' ? ' ' : parts[1].replace(/_/g, ' ');
                const to = parts[2] === '_' ? ' ' : parts[2].replace(/_/g, ' ');
                if (from && to && !from.includes(' ') && !to.includes(' ')) {
                    this.repRules.push([from, to]);
                }
                continue;
            }
            if ((cmd === 'SFX' || cmd === 'PFX') && parts.length >= 4) {
                const flag = parts[1];
                // Header line: SFX <flag> <Y|N> <count>
                if ((parts[2] === 'Y' || parts[2] === 'N') && /^\d+$/.test(parts[3])) {
                    crossMap.set(`${cmd}:${flag}`, parts[2] === 'Y');
                    continue;
                }
                // Rule line: SFX <flag> <strip> <add[/flags]> <cond>
                const strip = parts[2] === '0' ? '' : parts[2];
                const rawAdd = parts[3] === '0' ? '' : parts[3];
                const add = rawAdd.split('/')[0];
                const condPattern = parts[4] || '.';
                const cross = crossMap.get(`${cmd}:${flag}`) ?? false;
                const rule = {
                    flag,
                    cross,
                    strip,
                    add,
                    condPattern,
                    condRegex: null,
                };
                if (cmd === 'SFX') {
                    const list = this.sfxByAdd.get(add);
                    if (list)
                        list.push(rule);
                    else
                        this.sfxByAdd.set(add, [rule]);
                    if (add.length > this.maxSfxLen)
                        this.maxSfxLen = add.length;
                }
                else {
                    const list = this.pfxByAdd.get(add);
                    if (list)
                        list.push(rule);
                    else
                        this.pfxByAdd.set(add, [rule]);
                    if (add.length > this.maxPfxLen)
                        this.maxPfxLen = add.length;
                }
            }
        }
    }
    hasStemWithFlag(stem, flag) {
        const exact = this.stemFlags.get(stem);
        if (exact !== undefined && exact.includes(flag))
            return true;
        const low = this.stemFlagsLower.get(stem.toLowerCase());
        return low !== undefined && low.includes(flag);
    }
    checkSingleWord(word) {
        if (!word)
            return true;
        if (this.stemFlags.has(word))
            return true;
        const lower = word.toLowerCase();
        // Allow exact lowercase match if original is Capitalized or ALL CAPS
        if (this.stemFlags.has(lower))
            return true;
        if (this.stemFlagsLower.has(lower)) {
            // Only treat lowercase input as valid if dictionary actually contains lowercase or matching case
            if (word === lower && !this.stemFlags.has(lower)) {
                // Capitalized proper noun in dic (e.g. Brasil) shouldn't make lowercase "brasil" pass if strict,
                // unless it's a common word. Checking stemFlagsLower is safe for standard VERO inflections.
            }
            else {
                return true;
            }
        }
        // Check Suffix rules (reverse match on ending)
        const maxS = Math.min(this.maxSfxLen, lower.length);
        for (let sLen = 0; sLen <= maxS; sLen++) {
            const ending = sLen === 0 ? '' : lower.slice(lower.length - sLen);
            const rules = this.sfxByAdd.get(ending);
            if (!rules)
                continue;
            const basePrefix = lower.slice(0, lower.length - sLen);
            for (let r = 0; r < rules.length; r++) {
                const rule = rules[r];
                const stem = basePrefix + rule.strip;
                if (!stem)
                    continue;
                if (this.hasStemWithFlag(stem, rule.flag) && matchesCondition(stem, rule, false)) {
                    return true;
                }
            }
        }
        // Check Prefix rules (reverse match on start)
        const maxP = Math.min(this.maxPfxLen, lower.length);
        for (let pLen = 1; pLen <= maxP; pLen++) {
            const start = lower.slice(0, pLen);
            const rules = this.pfxByAdd.get(start);
            if (!rules)
                continue;
            const rest = lower.slice(pLen);
            for (let r = 0; r < rules.length; r++) {
                const rule = rules[r];
                if (!rule.cross && this.stemFlags.has(rule.strip + rest)) {
                    // Non-cross prefix on base stem
                }
                const stem = rule.strip + rest;
                if (this.hasStemWithFlag(stem, rule.flag) && matchesCondition(stem, rule, true)) {
                    return true;
                }
                // Prefix + Suffix cross-product (e.g., re- + -ava)
                if (rule.cross && rest.length > 1) {
                    const maxCS = Math.min(this.maxSfxLen, rest.length);
                    for (let sLen = 0; sLen <= maxCS; sLen++) {
                        const ending = sLen === 0 ? '' : rest.slice(rest.length - sLen);
                        const sRules = this.sfxByAdd.get(ending);
                        if (!sRules)
                            continue;
                        const mid = rest.slice(0, rest.length - sLen);
                        for (let sr = 0; sr < sRules.length; sr++) {
                            const sRule = sRules[sr];
                            if (!sRule.cross)
                                continue;
                            const baseStem = rule.strip + mid + sRule.strip;
                            const flags = this.stemFlags.get(baseStem) ?? this.stemFlagsLower.get(baseStem);
                            if (flags &&
                                flags.includes(rule.flag) &&
                                flags.includes(sRule.flag) &&
                                matchesCondition(baseStem, sRule, false) &&
                                matchesCondition(baseStem, rule, true)) {
                                return true;
                            }
                        }
                    }
                }
            }
        }
        return false;
    }
    correct(word) {
        if (!word || word.length <= 1 || /^\d+$/.test(word))
            return true;
        const cached = this.correctCache.get(word);
        if (cached !== undefined)
            return cached;
        let ok = this.checkSingleWord(word);
        // Handle Portuguese hyphenated compounds & enclisis (e.g. guarda-chuva, diz-se, fazê-lo)
        if (!ok && word.includes('-')) {
            const parts = word.split('-').filter(Boolean);
            if (parts.length >= 2) {
                const encliticPronouns = new Set(['me', 'te', 'se', 'o', 'a', 'os', 'as', 'lo', 'la', 'los', 'las', 'no', 'na', 'nos', 'nas', 'lhe', 'lhes', 'nos', 'vos']);
                const lastLower = parts[parts.length - 1].toLowerCase();
                if (parts.length === 2 && encliticPronouns.has(lastLower)) {
                    const verbPart = parts[0];
                    ok =
                        this.checkSingleWord(verbPart) ||
                            this.checkSingleWord(verbPart + 'r') ||
                            this.checkSingleWord(verbPart + 's') ||
                            this.checkSingleWord(verbPart.replace(/á$/, 'ar').replace(/ê$/, 'er').replace(/í$/, 'ir'));
                }
                else {
                    ok = parts.every((p) => this.checkSingleWord(p));
                }
            }
        }
        if (this.correctCache.size > 50000) {
            this.correctCache.clear();
        }
        this.correctCache.set(word, ok);
        return ok;
    }
    suggest(word) {
        const clean = word.trim();
        if (!clean)
            return [];
        const lower = clean.toLowerCase();
        const isCapitalized = clean[0] !== lower[0] && clean.slice(1) === lower.slice(1);
        const candidates = new Set();
        const addIfValid = (cand) => {
            if (candidates.size >= 12)
                return;
            if (!cand || cand === lower)
                return;
            if (this.correct(cand)) {
                candidates.add(isCapitalized ? cand[0].toUpperCase() + cand.slice(1) : cand);
            }
        };
        // 0. Multi-diacritic pt-BR suffix restoration (e.g. coracao -> coração, emocoes -> emoções, tambem -> também)
        const ptSuffixDiacritics = [
            [/cao$/, 'ção'],
            [/coes$/, 'ções'],
            [/sao$/, 'são'],
            [/soes$/, 'sões'],
            [/ao$/, 'ão'],
            [/oes$/, 'ões'],
            [/aes$/, 'ães'],
            [/ario$/, 'ário'],
            [/aria$/, 'ária'],
            [/arios$/, 'ários'],
            [/arias$/, 'árias'],
            [/avel$/, 'ável'],
            [/ivel$/, 'ível'],
            [/aveis$/, 'áveis'],
            [/iveis$/, 'íveis'],
            [/encia$/, 'ência'],
            [/ancia$/, 'ância'],
            [/em$/, 'ém'],
        ];
        for (const [re, repl] of ptSuffixDiacritics) {
            if (re.test(lower)) {
                addIfValid(lower.replace(re, repl));
            }
        }
        // Collapsed accidental doubled letters (e.g. "casssa" -> "casa", "muitoo" -> "muito")
        if (/(.)\1{2,}/.test(lower)) {
            addIfValid(lower.replace(/(.)\1{2,}/g, '$1'));
            addIfValid(lower.replace(/(.)\1{2,}/g, '$1$1'));
        }
        // 1. Diacritic / MAP single-char restoration (prioritized so accent errors appear first: voce -> você)
        for (let i = 0; i < lower.length; i++) {
            const ch = lower[i];
            for (const grp of MAP_GROUPS) {
                if (grp.includes(ch)) {
                    for (const alt of grp) {
                        if (alt !== ch) {
                            addIfValid(lower.slice(0, i) + alt + lower.slice(i + 1));
                        }
                    }
                }
            }
        }
        // 2. VERO REP phonetic/orthographic substitutions (highest precision in pt-BR)
        for (let i = 0; i < this.repRules.length; i++) {
            const [from, to] = this.repRules[i];
            let idx = lower.indexOf(from);
            while (idx !== -1) {
                addIfValid(lower.slice(0, idx) + to + lower.slice(idx + from.length));
                idx = lower.indexOf(from, idx + 1);
            }
        }
        // Common pt-BR phonetic confusions not always triggered in single REP
        const ptPairs = [
            ['z', 's'], ['s', 'z'], ['s', 'ç'], ['ç', 's'], ['ss', 'ç'], ['ç', 'ss'],
            ['x', 'ch'], ['ch', 'x'], ['g', 'j'], ['j', 'g'], ['c', 'qu'], ['sc', 's'],
            ['m', 'n'], ['n', 'm'], ['u', 'l'], ['l', 'u'],
        ];
        for (const [from, to] of ptPairs) {
            let idx = lower.indexOf(from);
            while (idx !== -1) {
                addIfValid(lower.slice(0, idx) + to + lower.slice(idx + from.length));
                idx = lower.indexOf(from, idx + 1);
            }
        }
        // 3. Edit distance 1 (delete, transpose, replace, insert)
        for (let i = 0; i < lower.length; i++) {
            // Delete
            addIfValid(lower.slice(0, i) + lower.slice(i + 1));
            // Transpose
            if (i + 1 < lower.length) {
                addIfValid(lower.slice(0, i) + lower[i + 1] + lower[i] + lower.slice(i + 2));
            }
            // Replace
            for (let c = 0; c < PORTUGUESE_TRY_CHARS.length; c++) {
                const ch = PORTUGUESE_TRY_CHARS[c];
                if (ch !== lower[i]) {
                    addIfValid(lower.slice(0, i) + ch + lower.slice(i + 1));
                }
            }
            if (candidates.size >= 8)
                break;
        }
        if (candidates.size < 6) {
            for (let i = 0; i <= lower.length; i++) {
                for (let c = 0; c < PORTUGUESE_TRY_CHARS.length; c++) {
                    addIfValid(lower.slice(0, i) + PORTUGUESE_TRY_CHARS[c] + lower.slice(i));
                    if (candidates.size >= 8)
                        break;
                }
                if (candidates.size >= 8)
                    break;
            }
        }
        return Array.from(candidates).slice(0, 6);
    }
}
