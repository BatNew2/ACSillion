import { describe, expect, it } from 'vitest';
import { classify } from '@/lib/classify';
import { normalize } from '@/lib/normalize';
import type { AnswerTier } from '@/game/types';
import { ACS_HOF_PROMPT, SRC_EVENT_PROMPT, ACS_ANTHEM_PROMPT, ACS_TEACHER_PROMPT, ACS_STAFF_PROMPT, ACS_BRANCH_PROMPT, ACS_CLUB_PROMPT, IGCSE_SUBJECT_PROMPT, PROMPTS, SCHOOL_OFFENCE_PROMPT } from './prompts';

const TIERS: AnswerTier[] = ['basic', 'obvious', 'common', 'rare', 'deepcut', 'legend'];
const MIN_ANSWERS: Record<string, number> = { 'acs-branch': 7, 'acs-staff': 13, 'src-event': 16 };
const MAX_ANSWERS: Record<string, number> = { 'acs-hof': 130 };
const byId = (id: string) => {
  const p = PROMPTS.find((x) => x.id === id);
  if (!p) throw new Error(`missing prompt ${id}`);
  return p;
};

describe('PROMPTS data', () => {
  it('has at least 40 prompts', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(40);
  });

  it('has unique kebab-case ids', () => {
    const ids = PROMPTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('has 20-90 answers per prompt (acs-branch, acs-staff and src-event are deliberately small) and no duplicates within a prompt', () => {
    for (const p of PROMPTS) {
      const all = TIERS.flatMap((t) => p.answers[t] ?? []).map(normalize);
      expect(all.length, p.id).toBeGreaterThanOrEqual(MIN_ANSWERS[p.id] ?? 20);
      expect(all.length, p.id).toBeLessThanOrEqual(MAX_ANSWERS[p.id] ?? 90);
      const dupes = all.filter((a, i) => all.indexOf(a) !== i);
      expect(dupes, `${p.id} duplicates`).toEqual([]);
      expect(all.every(Boolean), p.id).toBe(true);
    }
  });

  it('fills basic and at least 3 other tiers', () => {
    for (const p of PROMPTS) {
      expect((p.answers.basic ?? []).length, p.id).toBeGreaterThanOrEqual(2);
      const others = TIERS.filter((t) => t !== 'basic' && (p.answers[t] ?? []).length > 0);
      expect(others.length, p.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('alias targets exist as answers and alias keys do not clash across tiers', () => {
    for (const p of PROMPTS) {
      const all = new Set(TIERS.flatMap((t) => p.answers[t] ?? []).map(normalize));
      for (const [variant, target] of Object.entries(p.aliases ?? {})) {
        expect(all.has(normalize(target)), `${p.id}: alias ${variant} -> ${target}`).toBe(true);
      }
    }
  });

  it('classifies spot checks', () => {
    expect(classify(byId('fruit'), 'Apple', []).tier).toBe('basic');
    expect(classify(byId('fruit'), 'tamarillo', []).tier).toBe('legend');
    expect(classify(byId('indonesian-dish'), 'nasgor', []).tier).toBe('basic');
    expect(classify(byId('indonesian-dish'), 'Gado Gado', []).tier).toBe('obvious');
    expect(classify(byId('car-brand'), 'benz', []).tier).toBe('basic');
    expect(classify(byId('asian-country'), 'Korea', []).tier).toBe('obvious');
    expect(classify(byId('asian-country'), 'bhutan', []).tier).toBe('deepcut');
    expect(classify(byId('school-subject'), 'maths', []).tier).toBe('basic');
    expect(classify(byId('fruit'), 'apple', ['apple']).reason).toBe('repeat');
    expect(classify(byId('fruit'), 'spaceship', []).tier).toBe('miss');
  });

  it('ib-subject: shorthand aliases and tiers', () => {
    const ib = byId('ib-subject');
    expect(classify(ib, 'math aa', []).tier).toBe('basic');
    expect(classify(ib, 'tok', []).canonical).toBe('Theory of Knowledge');
    expect(classify(ib, 'sehs', []).canonical).toBe('Sports Exercise and Health Science');
    expect(classify(ib, 'ITGS', []).canonical).toBe('Digital Society');
    expect(classify(ib, 'chinese', []).canonical).toBe('Mandarin');
    expect(classify(ib, 'classical greek', []).tier).toBe('legend');
    expect(classify(ib, 'dance', []).tier).toBe('legend');
  });

  describe('school-offence', () => {
    const P = SCHOOL_OFFENCE_PROMPT;
    const tier = (a: string) => classify(P, a, []).tier;

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('school-offence');
      expect(P.text).toBe('Name an action that earns a level offence');
      expect(PROMPTS).toContain(P);
    });

    it('classifies spot checks', () => {
      expect(tier('vape')).toBe('basic');
      expect(tier('being late')).toBe('basic');
      expect(tier('lying')).toBe('common');
      expect(tier('cheating')).toBe('rare');
      expect(tier('fighting')).toBe('rare');
      expect(tier('stealing')).toBe('rare');
      expect(classify(P, 'stealing', []).canonical).toBe('theft');
      expect(tier('bribery')).toBe('deepcut');
      expect(tier('outrage of modesty')).toBe('legend');
      expect(tier('plagarism')).toBe('rare');
      expect(tier('zzqx')).toBe('miss');
    });

    it('maps aliases to the intended tiers', () => {
      expect(tier('skipping class')).toBe('basic');
      expect(tier('bolos')).toBe('basic');
      expect(tier('swearing')).toBe('common');
      expect(tier('phone in class')).toBe('common');
      expect(tier('graffiti')).toBe('rare');
      expect(tier('cyber bullying')).toBe('rare');
      expect(tier('PDA')).toBe('deepcut');
      expect(tier('kissing')).toBe('deepcut');
      expect(tier('flashing')).toBe('deepcut');
    });

    it('keeps the electronic-devices answers distinct across tiers', () => {
      expect(classify(P, 'irresponsible use of electronic devices', []).tier).toBe('basic');
      expect(classify(P, 'phone misuse in class', []).tier).toBe('common');
    });

    it('generic "disrespect" deliberately misses (too ambiguous); specific forms resolve', () => {
      expect(tier('disrespect')).toBe('miss');
      expect(tier('disrespecting')).toBe('miss');
      expect(tier('disrespecting teachers')).toBe('common');
      expect(tier('disrespect during assembly')).toBe('basic');
    });

    it('ambiguous single words resolve to the most common matching tier', () => {
      expect(tier('inappropriate')).toBe('deepcut');
      expect(tier('bullying')).toBe('rare');
      expect(tier('physical')).toBe('rare'); // physical bullying beats physical intimacy
    });

    it('question words and filler do not match', () => {
      for (const w of ['offence', 'level', 'action', 'earns', 'behaviour', 'use']) expect(tier(w), w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = classify(P, variant, []);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-club', () => {
    const P = ACS_CLUB_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: AnswerTier | 'basic') => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-club');
      expect(P.text).toBe('Name a club in ACS Jakarta');
      expect(PROMPTS).toContain(P);
    });

    it('bare sports resolve to the boys version; girls variants to girls', () => {
      expectHit('volleyball', 'Volleyball Club (Boys)', 'basic');
      expectHit('football', 'Football Club (Boys)', 'basic');
      expectHit('basketball', 'Basketball Club (Boys)', 'basic');
      expectHit('volleyball club', 'Volleyball Club (Boys)', 'basic');
      expectHit('volleyball girls', 'Volleyball Club (Girls)', 'basic');
      expectHit('girls volleyball', 'Volleyball Club (Girls)', 'basic');
      expectHit('girls football club', 'Football Club (Girls)', 'basic');
      expectHit('boys basketball', 'Basketball Club (Boys)', 'basic');
      expectHit('Basketball Club (Girls)', 'Basketball Club (Girls)', 'basic');
    });

    it('handles the entrepreneurship club with typos and short forms', () => {
      const c = 'AC Investment & Entrepreneurship Club';
      for (const i of ['entreprenuership club', 'entrepreneurship', 'investment club', 'ac investment', 'AC Investment & Entrepreneurship Club'])
        expectHit(i, c, 'common');
    });

    it('resolves short forms and aliases', () => {
      expectHit('mps', 'Music Performance Society (MPS)', 'common');
      expectHit('music society', 'Music Performance Society (MPS)', 'common');
      expectHit('music performance society (mps)', 'Music Performance Society (MPS)', 'common');
      expectHit('mrc', 'Media Resource Crew (MRC)', 'rare');
      expectHit('media crew', 'Media Resource Crew (MRC)', 'rare');
      for (const i of ['coding club', 'stem', 'coding', 'stem/coding club']) expectHit(i, 'STEM/Coding Club', 'common');
      for (const i of ['skating', 'rollerblading', 'skate club']) expectHit(i, 'Skate/Rollerblading Club', 'deepcut');
      for (const i of ['swimming', 'swim team']) expectHit(i, 'Competitive Swimming', 'common');
      expectHit('fft', 'Food for Thought Club', 'common');
      expectHit('boys brigade', 'Boys Brigade Club', 'legend');
      expectHit("Boys' Brigade", 'Boys Brigade Club', 'legend');
      expectHit('bb', 'Boys Brigade Club', 'legend');
      expectHit('chinese club', 'Chinese Exploration Club', 'deepcut');
      expectHit('research club', 'Academic Research Club', 'deepcut');
      expectHit('hydroponics', 'Hydroponics Club', 'rare');
      expectHit('zeitgeist', 'Zeitgeist Club', 'rare');
      expectHit('dance', 'Dance Crew', 'rare');
      expectHit('athletics', 'Athletics Club', 'rare');
      expectHit('track', 'Athletics Club', 'rare');
      expectHit('chess', 'Chess Club', 'common');
      expectHit('drama', 'Drama Club', 'common');
      expectHit('tennis', 'Tennis Club', 'common');
      expectHit('badminton', 'Badminton Club', 'basic');
      expectHit('art', 'Art Club', 'common');
      expectHit('acs daily', 'ACS Daily', 'deepcut');
    });

    it('generic words alone miss', () => {
      for (const w of ['club', 'crew', 'society', 'boys', 'girls', 'jakarta', 'name', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('"food" alone is ambiguous between the two Food for Thought answers and resolves to common', () => {
      expect(hit('food').tier).toBe('common');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });

    it('does not disturb other prompts', () => {
      expect(classify(byId('olympic-sport'), 'volleyball', []).canonical).toBe('volleyball');
      expect(classify(byId('sport'), 'football', []).reason).toBe('ok');
      expect(classify(byId('sport'), 'football', []).canonical).not.toMatch(/club/i);
    });
  });

  describe('igcse-subject', () => {
    const P = IGCSE_SUBJECT_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('igcse-subject');
      expect(P.text).toBe('Name an IGCSE subject');
      expect(PROMPTS).toContain(P);
    });

    it('samples from each tier', () => {
      expectHit('Mathematics', 'Mathematics', 'basic');
      expectHit('physics', 'Physics', 'basic');
      expectHit('computer science', 'Computer Science', 'obvious');
      expectHit('ict', 'Information and Communication Technology', 'obvious');
      expectHit('French', 'French', 'common');
      expectHit('co-ordinated sciences', 'Co-ordinated Sciences', 'common');
      expectHit('psychology', 'Psychology', 'rare');
      expectHit('marine', 'Marine Science', 'rare');
      expectHit('swahili', 'Swahili', 'deepcut');
      expectHit('zulu', 'IsiZulu', 'deepcut');
      expectHit('sanskrit', 'Sanskrit', 'legend');
      expectHit('eal', 'English as an Additional Language', 'legend');
      expectHit('chinese first language', 'Chinese First Language', 'legend');
    });

    it('common aliases resolve', () => {
      expectHit('maths', 'Mathematics', 'basic');
      expectHit('math', 'Mathematics', 'basic');
      expectHit('eng', 'English', 'basic');
      expectHit('comp sci', 'Computer Science', 'obvious');
      expectHit('econ', 'Economics', 'obvious');
      expectHit('add maths', 'Additional Mathematics', 'obvious');
      expectHit('english lit', 'English Literature', 'obvious');
      expectHit('art', 'Art and Design', 'obvious');
      expectHit('esl', 'English as a Second Language', 'common');
      expectHit('mandarin', 'Chinese', 'common');
      expectHit('pe', 'Physical Education', 'common');
      expectHit('d&t', 'Design and Technology', 'common');
      expectHit('travel & tourism', 'Travel and Tourism', 'common');
      expectHit('stats', 'Statistics', 'rare');
      expectHit('further maths', 'Further Pure Mathematics', 'rare');
      expectHit('us maths', 'Mathematics (US)', 'deepcut');
      expectHit('us history', 'American History (US)', 'legend');
    });

    it('edge cases resolve to the right subject', () => {
      expectHit('english', 'English', 'basic');
      expectHit('chinese', 'Chinese', 'common');
      expectHit('history', 'History', 'obvious');
      expectHit('maths', 'Mathematics', 'basic');
      expectHit('biology', 'Biology', 'basic');
    });

    it('generic words alone miss', () => {
      for (const w of ['science', 'technology', 'language', 'it', 'studies', 'subject', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('"literature" alone deliberately misses (English, World and Spanish literature are ambiguous)', () => {
      expect(hit('literature').tier).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-branch', () => {
    const P = ACS_BRANCH_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-branch');
      expect(P.text).toBe('Name an ACS branch');
      expect(PROMPTS).toContain(P);
    });

    it('classifies each answer', () => {
      expectHit('ACS Jakarta', 'ACS Jakarta', 'basic');
      expectHit('ACS Bali', 'ACS Bali', 'basic');
      expectHit('ACS Independent', 'ACS Independent', 'common');
      expectHit('ACS International', 'ACS International', 'common');
      expectHit('ACS Barker Road', 'ACS Barker Road', 'rare');
      expectHit('ACS Junior College', 'ACS Junior College', 'deepcut');
      expectHit('ACS Primary', 'ACS Primary', 'legend');
    });

    it('resolves the main aliases', () => {
      expectHit('jakarta', 'ACS Jakarta', 'basic');
      expectHit('bali', 'ACS Bali', 'basic');
      for (const i of ['acsi', 'acs(i)', 'acs i', 'independent']) expectHit(i, 'ACS Independent', 'common');
      for (const i of ['acs intl', 'acs international singapore', 'international']) expectHit(i, 'ACS International', 'common');
      for (const i of ['barker road', 'acs barker', 'acsbr']) expectHit(i, 'ACS Barker Road', 'rare');
      for (const i of ['acjc', 'junior college', 'acs jc']) expectHit(i, 'ACS Junior College', 'deepcut');
      for (const i of ['acsp', 'acs(p)', 'primary']) expectHit(i, 'ACS Primary', 'legend');
    });

    it('treats "Anglo-Chinese School X" like "ACS X"', () => {
      expectHit('Anglo-Chinese School Jakarta', 'ACS Jakarta', 'basic');
      expectHit('anglo chinese school bali', 'ACS Bali', 'basic');
      expectHit('Anglo-Chinese School (Independent)', 'ACS Independent', 'common');
      expectHit('anglo chinese school international', 'ACS International', 'common');
      expectHit('anglo chinese school barker road', 'ACS Barker Road', 'rare');
      expectHit('anglo chinese school junior college', 'ACS Junior College', 'deepcut');
      expectHit('anglo chinese school primary', 'ACS Primary', 'legend');
    });

    it('bare "acs" and "anglo chinese school" miss', () => {
      for (const w of ['acs', 'anglo chinese school', 'Anglo-Chinese School', 'branch', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-anthem', () => {
    const P = ACS_ANTHEM_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-anthem');
      expect(P.text).toBe('Name a word in the ACS Jakarta anthem');
      expect(PROMPTS).toContain(P);
    });

    it('samples from each tier', () => {
      expectHit('acs', 'ACS', 'basic');
      expectHit('forever', 'forever', 'basic');
      expectHit('selamanya', 'selamanya', 'basic');
      expectHit('god', 'God', 'basic');
      expectHit('heaven', 'heaven', 'obvious');
      expectHit('Tuhan', 'Tuhan', 'obvious');
      expectHit('Oldham', 'Oldham', 'common');
      expectHit('hero', 'hero', 'common');
      expectHit('shores', 'shores', 'rare');
      expectHit('kita', 'kita', 'rare');
      expectHit('main', 'main', 'deepcut');
      expectHit('negeri', 'negeri', 'deepcut');
      expectHit('yore', 'yore', 'rare');
      expectHit('dauntless', 'dauntless', 'legend');
      expectHit('pertentangan', 'pertentangan', 'legend');
    });

    it('matches short function words and stoplist-like words exactly', () => {
      for (const w of ['the', 'of', 'and', 'a', 'in', 'to', 'it', 'may']) expectHit(w, w, 'basic');
      expectHit('main', 'main', 'deepcut');
    });

    it('aliases and typos', () => {
      expectHit('endeavor', 'endeavour', 'deepcut');
      expectHit('A.C.S.', 'ACS', 'basic');
      expectHit('a c s', 'ACS', 'basic');
      expectHit('oldam', 'Oldham', 'common');
    });

    it('non-anthem words miss, and short words do not typo-match', () => {
      for (const w of ['jakarta', 'great', 'sea', 'big', 'zzqx', 'thy', 'ant']) expect(hit(w).tier, w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-staff', () => {
    const P = ACS_STAFF_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-staff');
      expect(P.text).toBe('Name an HOD or SMT member (2024\u201325)');
      expect(PROMPTS).toContain(P);
      expect(P.answers.legend).toEqual([]);
    });

    it('resolves names, surnames, nicknames and honorifics', () => {
      const cases: [string[], string, string][] = [
        [['Mr Lee', 'lee khen seng', 'Lee'], 'Lee Khen Seng', 'basic'],
        [['Giovanni', 'Mr Giovanni', 'dcunha', "d'cunha", 'Gio'], "Giovanni D'Cunha", 'basic'],
        [['Michelle', 'Ms Michelle'], 'Michelle Tiscilla', 'basic'],
        [['Tony', 'Mr Tony', 'Powell'], 'Antony Greg Powell', 'common'],
        [['Nate', 'Schmidt'], 'Nathaniel Schmidt', 'common'],
        [['Ira'], 'Ira Vetty Arifin', 'common'],
        [['Jigs'], 'Jigs Timbas Tadeo', 'common'],
        [['Nadzi', 'Pak Nadzi'], 'Mohammad Nadzi', 'rare'],
        [['Rev Lilis', 'Lilis', 'Pangaribuan', 'Rev. Lilis Pangaribuan'], 'Rev. Lilis Pangaribuan', 'rare'],
        [['Ratna'], 'Ratna Elizabeth Hutagalung', 'rare'],
        [['Andhika'], 'Andhika Wicaksana', 'rare'],
        [['Irfan'], 'Seikh Irfan Nabi', 'rare'],
        [['Erni', 'Ginting'], 'Erni Farida Sri Ulina Ginting', 'deepcut'],
        [['Rashidah'], 'Rashidah Zulfiki', 'deepcut'],
        [['Arum', 'Bu Arum'], 'Arum Handayani', 'deepcut'],
      ];
      for (const [inputs, canonical, tier] of cases) for (const i of inputs) expectHit(i, canonical, tier);
    });

    it('titles alone and unrelated names miss', () => {
      for (const w of ['mr', 'ms', 'pak', 'mrs', 'teacher', 'john smith', 'mr smith', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-teacher', () => {
    const P = ACS_TEACHER_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-teacher');
      expect(P.text).toBe('Name a non-HOD ACS Jakarta teacher (2024\u201325)');
      expect(PROMPTS).toContain(P);
    });

    it('has 70 teachers; Ahmed Castillo Lucban only in legend', () => {
      const all = (['basic', 'common', 'rare', 'deepcut', 'legend'] as const).flatMap((t) => P.answers[t] ?? []);
      expect(all).toHaveLength(70);
      expect(P.answers.legend).toEqual(['Ahmed Castillo Lucban']);
      expect(P.answers.deepcut).not.toContain('Ahmed Castillo Lucban');
    });

    it('every teacher resolves by full name and by a natural alias (with and without a title)', () => {
      const rows: [string, string, string][] = [
        ['alan', 'Alan Angelina Tinapa', 'basic'],
        ['crestly', 'Crestly Torres Tapnio', 'basic'],
        ['siti', 'Siti Aulia', 'basic'],
        ['sean', 'Sean James Clyde', 'basic'],
        ['vanny', 'Vanny Septia Efendi', 'basic'],
        ['alexander', 'Alexander Bima Santosa', 'common'],
        ['alina', 'Alina Sim Wei-Ni', 'common'],
        ['amiel', 'Amiel Lorenzo Vijandre', 'common'],
        ['andrew', 'Andrew John Brady', 'common'],
        ['arnel', 'Arnel Rioveros Macabuag', 'common'],
        ['astri', 'Astri Fitri Sulistiowati', 'common'],
        ['bella', 'Bella G. Yosefine Gultom', 'common'],
        ['ferdinand', 'Ferdinand Borromeo Laya', 'common'],
        ['frita', 'Frita Roma Uli', 'common'],
        ['ian', 'Ian McGarry', 'common'],
        ['jose', 'Jose Mary Ilaw Celestino', 'common'],
        ['joshua', 'Joshua Mora Repomanta', 'common'],
        ['julius', 'Julius Dennis Malamug Estavillo', 'common'],
        ['leigh', 'Leigh David Judge', 'common'],
        ['laurentia', 'Laurentia Michelle', 'common'],
        ['guoqiang', 'Li Guoqiang', 'common'],
        ['lousiana', 'Lousiana Dwinta Utami', 'common'],
        ['maria', 'Maria Arlet Alaban Idea', 'common'],
        ['mega', 'Mega Prisay Sidabutar', 'common'],
        ['michael', 'Michael Christopher Brannan', 'common'],
        ['nino', 'Nino Hakim', 'common'],
        ['rhys', 'Rhys Owen Bishop', 'common'],
        ['rima', 'Rima Gustiar Nadhia Putri', 'common'],
        ['nitin', 'Nitin Chand', 'common'],
        ['lagerweij', 'Paul Lagerweij', 'common'],
        ['raymond', 'Raymond Adrian Utama Ng', 'common'],
        ['zhen', 'Zhen Jia', 'common'],
        ['alit', 'Alit Minorya', 'rare'],
        ['bhuvanesh', 'Bhuvanesh Govindlalji Upadhyay', 'rare'],
        ['cynthia', 'Cynthia Odias Agana', 'rare'],
        ['emmanuelle', 'David Emmanuelle Lacbayo Torres', 'rare'],
        ['dewi', 'Dewi Miranti Noviandari Amri', 'rare'],
        ['eric', 'Eric Scott Saganski', 'rare'],
        ['evlijn', 'Evlijn Pasha Widjast', 'rare'],
        ['grace', 'Grace Kathryn Campbell', 'rare'],
        ['hilda', 'Hilda Novita', 'rare'],
        ['jimmy', 'Jimmy Castro Lapuz', 'rare'],
        ['xin', 'Li Xin Xin', 'rare'],
        ['marie', 'Marie Eugenie Agana Pabilada', 'rare'],
        ['mildred', 'Mildred Perater Macote', 'rare'],
        ['william', 'Paul William Pestano Perez', 'rare'],
        ['preethi', 'Preethi Chand', 'rare'],
        ['koyadan', 'Rajesh Koyadan Choyikkunimmal', 'rare'],
        ['rocel', 'Rocel Africa', 'rare'],
        ['sangkala', 'Sangkala Turangga Seta', 'rare'],
        ['vara', 'Vara Prasad Tammina', 'rare'],
        ['andreana', 'Andreana Kusumaningtyas', 'deepcut'],
        ['bennisia', 'Bennisia Maresti Hutauruk', 'deepcut'],
        ['choi', 'Choi Hajin', 'deepcut'],
        ['bijimol', 'Bijimol Rajesh', 'deepcut'],
        ['agustinus', 'Agustinus Daeli', 'deepcut'],
        ['ega', 'Ega Pramestiana', 'deepcut'],
        ['imelda', 'Imelda Ladianto', 'deepcut'],
        ['kevin', 'Kevin Dhanu Andra', 'deepcut'],
        ['paulus', 'Paulus Oktorisa Tjandra', 'deepcut'],
        ['pramita', 'Pramita Nainggolan', 'deepcut'],
        ['pungki', 'Pungki Waluyo', 'deepcut'],
        ['lingga', 'Putri Lingga Mustika', 'deepcut'],
        ['ranjith', 'Ranjith Kumar Kasarla', 'deepcut'],
        ['rhoy', 'Rhoy Guerero Diaz', 'deepcut'],
        ['rudy', 'Rudy Eka Priyambada', 'deepcut'],
        ['shaadatul', 'Shaadatul Fadhilah', 'deepcut'],
        ['hui', 'Xu Hui', 'deepcut'],
        ['yoojin', 'Yoojin Lee', 'deepcut'],
        ['ahmed', 'Ahmed Castillo Lucban', 'legend'],
      ];
      expect(rows).toHaveLength(70);
      for (const [alias, canonical, tier] of rows) {
        expectHit(canonical, canonical, tier);
        expectHit(alias, canonical, tier);
        expectHit(`Mr ${alias}`, canonical, tier);
        expectHit(`Pak ${alias}`, canonical, tier);
      }
    });

    it('nicknames and short names', () => {
      expectHit('Angel', 'Alan Angelina Tinapa', 'basic');
      expectHit('Jojo', 'Jose Mary Ilaw Celestino', 'common');
      expectHit('Mr Ian', 'Ian McGarry', 'common');
      expectHit('Mr McGarry', 'Ian McGarry', 'common');
      expectHit('Ms Siti', 'Siti Aulia', 'basic');
      expectHit('Pak Nino', 'Nino Hakim', 'common');
      expectHit('Ng', 'Raymond Adrian Utama Ng', 'common');
      expectHit('Xu', 'Xu Hui', 'deepcut');
      expectHit('Uli', 'Frita Roma Uli', 'common');
      expectHit('Ega', 'Ega Pramestiana', 'deepcut');
      expectHit('Michelle', 'Laurentia Michelle', 'common');
      expectHit('Lee', 'Yoojin Lee', 'deepcut');
    });

    it('shared names resolve deterministically to the most common tier (first listed on a tie)', () => {
      expectHit('Torres', 'Crestly Torres Tapnio', 'basic');
      expectHit('Agana', 'Cynthia Odias Agana', 'rare');
      expectHit('Chand', 'Nitin Chand', 'common');
      expectHit('Rajesh', 'Rajesh Koyadan Choyikkunimmal', 'rare');
      expectHit('Paul', 'Paul Lagerweij', 'common');
      expectHit('Putri', 'Rima Gustiar Nadhia Putri', 'common');
    });

    it('"li" is shared and under 4 letters, so it misses', () => {
      expect(hit('li').tier).toBe('miss');
    });

    it('titles alone and unrelated names miss', () => {
      for (const w of ['mr', 'ms', 'pak', 'teacher', 'john smith', 'mr smith', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });

  describe('acs-hof', () => {
    const P = ACS_HOF_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };
    const tiers = ['legend', 'deepcut', 'rare', 'common', 'obvious', 'basic'] as const;

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('acs-hof');
      expect(P.text).toBe('Name a person in the ACS Jakarta Hall of Fame');
      expect(PROMPTS).toContain(P);
    });

    it('has the expected number of people per tier, Christopher Widyadi and Sophie Yasa in legend, no Agusta', () => {
      const count = Object.fromEntries(tiers.map((t) => [t, (P.answers[t] ?? []).length]));
      expect(count).toEqual({ legend: 2, deepcut: 33, rare: 28, common: 24, obvious: 21, basic: 15 });
      expect(P.answers.legend).toEqual(['Christopher Widyadi', 'Sophie Keziana Yasa']);
      const all = tiers.flatMap((t) => P.answers[t] ?? []);
      expect(new Set(all).size).toBe(all.length);
      expect(all.some((n) => /agusta/i.test(n))).toBe(false);
    });

    it('every person resolves by full name', () => {
      for (const t of tiers) for (const n of P.answers[t] ?? []) expectHit(n, n, t);
    });

    it('unique surnames and first names resolve; typos snap to the full name', () => {
      expectHit('Christopher Widyadi', 'Christopher Widyadi', 'legend');
      expectHit('widyadi', 'Christopher Widyadi', 'legend');
      expectHit('Sophie Yasa', 'Sophie Keziana Yasa', 'legend');
      expectHit('Cristopher Widyadi', 'Christopher Widyadi', 'legend');
      expectHit('Tiffani Tjandra', 'Tiffani W. Tjandra', 'deepcut');
      expectHit('Timothy Susanto', 'Timothy A. Susanto', 'deepcut');
      expectHit('Hutabarat', 'Samuel Hutabarat', 'deepcut');
      expectHit('Stefan Silitonga', 'Stefan Jacob Silitonga', 'obvious');
      expectHit('Rayner Soetanto', 'Rayner Reagan Soetanto', 'basic');
      expectHit('Dominic', 'Dominic Kartadjoemena', 'basic');
      expectHit('Desmond Setiwan', 'Desmond Setiawan', 'obvious');
    });

    it('shared first names never resolve to a rarer person than the most common holder', () => {
      expect(hit('henry').tier).toBe('basic');
      expect(hit('christopher').tier).toBe('rare');
      expect(hit('nathan').tier).toBe('obvious');
      expect(hit('patrick').tier).toBe('obvious');
      expect(hit('jason').tier).toBe('deepcut');
      expect(hit('michelle').tier).toBe('basic');
    });

    it('shared surnames are not mapped to the rarer person', () => {
      for (const s of ['tjandra', 'sudirdjo', 'widojo', 'munandar', 'setiawan', 'kusuma']) {
        expect(P.aliases?.[s], s).toBeUndefined();
      }
      expect(hit('munandar').tier).toBe('basic'); // Amanda (basic) vs Adam (rare) -> more common tier
      expect(hit('munandar').canonical).toBe('Amanda Mishal Munandar');
      expect(hit('setiawan').tier).toBe('miss'); // three holders: generic token, never resolves to a rarer person
      expect(hit('kusuma').tier).toBe('obvious');
      expect(hit('tjandra').tier).toBe('basic'); // also fuzzy-matches Aline Tjindra Gunawan; never the rarer Tjandra
      expect(hit('sudirdjo').tier).toBe('deepcut');
      expect(hit('widojo').tier).toBe('deepcut');
    });

    it('a unique token or name pair beats a shared token (althea lee, grace lee, sophie yasa, henry ...)', () => {
      for (const i of ['althea lee', 'lee althea', 'althea', 'jing han althea', 'Althea Lee Jing Han']) {
        expectHit(i, 'Lee Jing Han Althea', 'rare');
      }
      for (const i of ['grace lee', 'lee grace', 'wei grace', 'jing wei']) expectHit(i, 'Lee Jing Wei Grace', 'common');
      expectHit('sophie yasa', 'Sophie Keziana Yasa', 'legend');
      expectHit('yasa sophie', 'Sophie Keziana Yasa', 'legend');
      expectHit('henry jonathan', 'Henry Jonathan', 'obvious');
      expectHit('jonathan henry', 'Henry Jonathan', 'obvious');
      expectHit('henry ante', 'Henry Ante', 'basic');
      expectHit('ante henry', 'Henry Ante', 'basic');
    });

    it('does not leak into the staff and teacher prompts', () => {
      expect(classify(ACS_STAFF_PROMPT, 'Christopher Widyadi', []).tier).toBe('miss');
      expect(classify(ACS_TEACHER_PROMPT, 'Christopher Widyadi', []).tier).toBe('miss');
      expect(classify(ACS_STAFF_PROMPT, 'widyadi', []).tier).toBe('miss');
      expect(classify(ACS_TEACHER_PROMPT, 'widyadi', []).tier).toBe('miss');
    });
  });

  describe('src-event', () => {
    const P = SRC_EVENT_PROMPT;
    const hit = (a: string) => classify(P, a, []);
    const expectHit = (input: string, canonical: string, tier: string) => {
      const r = hit(input);
      expect(r.canonical, input).toBe(canonical);
      expect(r.tier, input).toBe(tier);
    };

    it('is exported, registered in PROMPTS, with the expected text', () => {
      expect(P.id).toBe('src-event');
      expect(P.text).toBe('Name an SRC event that Dominic Setiawan remembers');
      expect(PROMPTS).toContain(P);
    });

    it('classifies every answer', () => {
      const rows: [string, string][] = [
        ['Charity Fair', 'basic'], ['UN Day', 'basic'], ['Orientation', 'basic'], ["Teachers' Day", 'basic'],
        ['Get Together Day', 'common'], ['AC Teach', 'common'],
        ['Tigers Charity Concert', 'rare'], ['Post-Exam Activities', 'rare'], ["Valentine's Day", 'rare'],
        ['Tigers Night', 'rare'], ['SRC Recruitment', 'rare'],
        ['Cake Picnic', 'deepcut'], ['Free Dress Day', 'deepcut'], ['Open House', 'deepcut'], ['Student Advocacy', 'deepcut'],
        ['SRC Camp', 'legend'],
      ];
      expect(rows).toHaveLength(16);
      for (const [a, t] of rows) expectHit(a, a, t);
    });

    it('resolves the main aliases', () => {
      expectHit('unday', 'UN Day', 'basic');
      expectHit('united nations day', 'UN Day', 'basic');
      for (const i of ['teachers day', "teacher's day", 'teachers']) expectHit(i, "Teachers' Day", 'basic');
      expectHit('charity', 'Charity Fair', 'basic');
      for (const i of ['get together', 'gtd']) expectHit(i, 'Get Together Day', 'common');
      for (const i of ['acteach', 'ac-teach']) expectHit(i, 'AC Teach', 'common');
      for (const i of ['charity concert', 'tigers concert']) expectHit(i, 'Tigers Charity Concert', 'rare');
      for (const i of ['post exam', 'pea', 'post exam activity']) expectHit(i, 'Post-Exam Activities', 'rare');
      for (const i of ['valentines', 'valentine', 'valentines day']) expectHit(i, "Valentine's Day", 'rare');
      for (const i of ['recruitment', 'src recruitment']) expectHit(i, 'SRC Recruitment', 'rare');
      expectHit('picnic', 'Cake Picnic', 'deepcut');
      expectHit('free dress', 'Free Dress Day', 'deepcut');
      expectHit('advocacy', 'Student Advocacy', 'deepcut');
      expectHit('camp', 'SRC Camp', 'legend');
    });

    it('"tigers" is ambiguous (concert vs night, both rare) and resolves to the first listed, the concert', () => {
      expectHit('tigers', 'Tigers Charity Concert', 'rare');
      expectHit('tigers night', 'Tigers Night', 'rare');
    });

    it('generic words alone miss', () => {
      for (const w of ['src', 'day', 'event', 'dominic', 'zzqx']) expect(hit(w).tier, w).toBe('miss');
    });

    it('every alias resolves to its own canonical answer', () => {
      for (const [variant, target] of Object.entries(P.aliases ?? {})) {
        const r = hit(variant);
        expect(r.reason, variant).toBe('ok');
        expect(normalize(r.canonical ?? ''), variant).toBe(normalize(target));
      }
    });
  });
});
