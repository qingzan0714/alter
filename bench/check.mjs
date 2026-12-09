#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

/**
 * Extract the last JSON object or array from an agent's final response.
 * Prefers fenced ```json blocks; falls back to balanced-brace scanning.
 */
export function extractJson(text) {
  if (!text || typeof text !== 'string') return null;

  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fenced.length - 1; i >= 0; i--) {
    const candidate = fenced[i][1].trim();
    try {
      return JSON.parse(candidate);
    } catch {
      // try earlier fenced block
    }
  }

  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // fall through
    }
  }

  // Scan from the last '}' backwards for a parseable JSON object
  const endIdx = text.lastIndexOf('}');
  if (endIdx !== -1) {
    for (let start = text.lastIndexOf('{', endIdx); start !== -1; start = text.lastIndexOf('{', start - 1)) {
      const slice = text.slice(start, endIdx + 1);
      try {
        return JSON.parse(slice);
      } catch {
        // continue scanning earlier '{'
      }
    }
  }
  return null;
}

function normStr(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

function normPrice(v) {
  if (typeof v === 'number') return v;
  const cleaned = String(v ?? '').replace(/[^0-9.-]/g, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function approxEq(a, b, tol = 0.02) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
}

export function checkTask(task, finalAnswer) {
  const reasons = [];
  const parsed = extractJson(finalAnswer);
  if (!parsed || typeof parsed !== 'object') {
    return { pass: false, reasons: ['Could not parse JSON from final answer'], parsed: null };
  }

  const spec = task.check;
  const exp = spec.expected;

  switch (spec.type) {
    case 'httpbin_form': {
      for (const key of ['custname', 'custtel', 'custemail', 'delivery', 'comments']) {
        if (normStr(parsed[key]) !== exp[key]) {
          reasons.push(`${key}: expected "${exp[key]}", got "${parsed[key]}"`);
        }
      }
      if (normStr(parsed.size).toLowerCase() !== exp.size.toLowerCase()) {
        reasons.push(`size: expected "${exp.size}", got "${parsed.size}"`);
      }
      const rawToppings = Array.isArray(parsed.topping)
        ? parsed.topping
        : Array.isArray(parsed.toppings)
          ? parsed.toppings
          : typeof parsed.topping === 'string'
            ? [parsed.topping]
            : [];
      const actualSet = [...new Set(rawToppings.map((x) => normStr(x).toLowerCase()))].sort();
      const expSet = [...exp.topping].map((x) => x.toLowerCase()).sort();
      if (JSON.stringify(actualSet) !== JSON.stringify(expSet)) {
        reasons.push(`topping: expected ${JSON.stringify(expSet)}, got ${JSON.stringify(actualSet)}`);
      }
      break;
    }

    case 'exact_fields': {
      for (const [k, v] of Object.entries(exp)) {
        if (typeof v === 'number') {
          const got = Number(parsed[k]);
          if (got !== v) reasons.push(`${k}: expected ${v}, got ${parsed[k]}`);
        } else {
          if (normStr(parsed[k]) !== normStr(v)) {
            reasons.push(`${k}: expected "${v}", got "${parsed[k]}"`);
          }
        }
      }
      break;
    }

    case 'contains_fields': {
      for (const [k, v] of Object.entries(exp)) {
        const got = normStr(parsed[k]);
        if (!got.includes(v)) {
          reasons.push(`${k}: expected to contain "${v}", got "${got}"`);
        }
      }
      break;
    }

    case 'downloaded_file': {
      const filename = normStr(parsed.filename);
      const savedPath = normStr(parsed.savedPath);
      const byteSize = Number(parsed.byteSize);
      if (!filename.toLowerCase().endsWith(exp.extension)) {
        reasons.push(`filename "${filename}" does not end with ${exp.extension}`);
      }
      if (!savedPath || !path.isAbsolute(savedPath)) {
        reasons.push(`savedPath "${savedPath}" is not an absolute path`);
      } else if (!fs.existsSync(savedPath)) {
        reasons.push(`savedPath does not exist on disk: ${savedPath}`);
      } else {
        const st = fs.statSync(savedPath);
        if (!st.isFile() || st.size < exp.minBytes) {
          reasons.push(`downloaded file is empty or not a regular file (size=${st.size})`);
        }
        if (!Number.isFinite(byteSize) || byteSize !== st.size) {
          reasons.push(`byteSize mismatch: reported ${byteSize}, actual ${st.size}`);
        }
      }
      break;
    }

    case 'array_contains_substrings': {
      const arr = parsed[spec.field];
      if (!Array.isArray(arr) || arr.length === 0) {
        reasons.push(`${spec.field} must be a non-empty array`);
      } else {
        const joined = arr.map(normStr).join('\n');
        for (const sub of exp) {
          if (!joined.includes(sub)) {
            reasons.push(`missing expected text "${sub}"`);
          }
        }
      }
      break;
    }

    case 'books_50': {
      const items = parsed.items;
      if (!Array.isArray(items) || items.length !== exp.count) {
        reasons.push(`items.length: expected ${exp.count}, got ${Array.isArray(items) ? items.length : typeof items}`);
        break;
      }
      for (const spot of exp.spotChecks) {
        const row = items[spot.index];
        if (!row) {
          reasons.push(`missing item at index ${spot.index}`);
          continue;
        }
        if (normStr(row.title) !== spot.title) {
          reasons.push(`item[${spot.index}].title: expected "${spot.title}", got "${row.title}"`);
        }
        const p = normPrice(row.price);
        if (!approxEq(p, spot.price, 0.01)) {
          reasons.push(`item[${spot.index}].price: expected ${spot.price}, got ${row.price}`);
        }
      }
      const sum = items.reduce((acc, row) => acc + normPrice(row.price), 0);
      if (!approxEq(sum, exp.sum, exp.sumTolerance ?? 0.05)) {
        reasons.push(`sum of 50 prices: expected ~${exp.sum}, got ${sum.toFixed(2)}`);
      }
      break;
    }

    case 'catalogue_compare': {
      for (const cat of ['travel', 'classics']) {
        const gotCat = parsed[cat];
        const expCat = exp[cat];
        if (!gotCat || typeof gotCat !== 'object') {
          reasons.push(`missing ${cat} object`);
          continue;
        }
        if (Number(gotCat.count) !== expCat.count) {
          reasons.push(`${cat}.count: expected ${expCat.count}, got ${gotCat.count}`);
        }
        for (const edge of ['cheapest', 'mostExpensive']) {
          const gotEdge = gotCat[edge] || {};
          const expEdge = expCat[edge];
          if (normStr(gotEdge.title) !== expEdge.title) {
            reasons.push(`${cat}.${edge}.title: expected "${expEdge.title}", got "${gotEdge.title}"`);
          }
          if (!approxEq(normPrice(gotEdge.price), expEdge.price, 0.01)) {
            reasons.push(`${cat}.${edge}.price: expected ${expEdge.price}, got ${gotEdge.price}`);
          }
        }
      }
      const oc = parsed.overallCheapest || {};
      if (normStr(oc.title) !== exp.overallCheapest.title) {
        reasons.push(`overallCheapest.title: expected "${exp.overallCheapest.title}", got "${oc.title}"`);
      }
      if (!approxEq(normPrice(oc.price), exp.overallCheapest.price, 0.01)) {
        reasons.push(`overallCheapest.price: expected ${exp.overallCheapest.price}, got ${oc.price}`);
      }
      break;
    }

    case 'books_category_agg': {
      for (const k of ['totalCount', 'fiveStarCount', 'under20Count']) {
        if (Number(parsed[k]) !== exp[k]) {
          reasons.push(`${k}: expected ${exp[k]}, got ${parsed[k]}`);
        }
      }
      if (!approxEq(normPrice(parsed.fiveStarAvgPrice), exp.fiveStarAvgPrice, 0.02)) {
        reasons.push(`fiveStarAvgPrice: expected ~${exp.fiveStarAvgPrice}, got ${parsed.fiveStarAvgPrice}`);
      }
      for (const edge of ['cheapestFiveStar', 'mostExpensiveFiveStar']) {
        const gotEdge = parsed[edge] || {};
        const expEdge = exp[edge];
        if (normStr(gotEdge.title) !== expEdge.title) {
          reasons.push(`${edge}.title: expected "${expEdge.title}", got "${gotEdge.title}"`);
        }
        if (!approxEq(normPrice(gotEdge.price), expEdge.price, 0.01)) {
          reasons.push(`${edge}.price: expected ${expEdge.price}, got ${gotEdge.price}`);
        }
      }
      break;
    }

    case 'cross_site_compare': {
      const items = parsed.items;
      if (!Array.isArray(items) || items.length !== exp.items.length) {
        reasons.push(`items.length: expected ${exp.items.length}, got ${Array.isArray(items) ? items.length : typeof items}`);
      } else {
        for (const expRow of exp.items) {
          const gotRow = items.find(
            (r) => r && normStr(r.product).toLowerCase() === expRow.product.toLowerCase()
          );
          if (!gotRow) {
            reasons.push(`missing product "${expRow.product}"`);
            continue;
          }
          for (const pk of ['demoblazePrice', 'webscraperPrice', 'diff']) {
            if (!approxEq(normPrice(gotRow[pk]), expRow[pk], 0.02)) {
              reasons.push(`${expRow.product}.${pk}: expected ${expRow[pk]}, got ${gotRow[pk]}`);
            }
          }
          if (normStr(gotRow.cheaper).toLowerCase() !== expRow.cheaper) {
            reasons.push(`${expRow.product}.cheaper: expected "${expRow.cheaper}", got "${gotRow.cheaper}"`);
          }
        }
      }
      for (const tk of ['totalDemoblaze', 'totalWebscraper']) {
        if (!approxEq(normPrice(parsed[tk]), exp[tk], 0.03)) {
          reasons.push(`${tk}: expected ${exp[tk]}, got ${parsed[tk]}`);
        }
      }
      break;
    }

    case 'demoqa_form': {
      if (parsed.blockedOnInvalidMobile !== exp.blockedOnInvalidMobile) {
        reasons.push(`blockedOnInvalidMobile: expected ${exp.blockedOnInvalidMobile}, got ${parsed.blockedOnInvalidMobile}`);
      }
      for (const k of ['modalTitle', 'studentName', 'studentEmail', 'gender', 'mobile', 'dateOfBirth', 'address', 'stateAndCity']) {
        if (normStr(parsed[k]) !== exp[k]) {
          reasons.push(`${k}: expected "${exp[k]}", got "${parsed[k]}"`);
        }
      }
      for (const listKey of ['subjects', 'hobbies']) {
        const raw = parsed[listKey];
        const parts = Array.isArray(raw)
          ? raw.map(normStr).filter(Boolean)
          : normStr(raw)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
        const gotSet = [...new Set(parts)].sort();
        const expSet = [...exp[listKey]].sort();
        if (JSON.stringify(gotSet) !== JSON.stringify(expSet)) {
          reasons.push(`${listKey}: expected ${JSON.stringify(expSet)}, got ${JSON.stringify(gotSet)}`);
        }
      }
      break;
    }

    case 'demoqa_webtables': {
      for (const k of ['rowCount', 'totalSalary', 'avgSalary']) {
        if (!approxEq(Number(parsed[k]), exp[k], 0.01)) {
          reasons.push(`${k}: expected ${exp[k]}, got ${parsed[k]}`);
        }
      }
      const rows = parsed.rows;
      if (!Array.isArray(rows) || rows.length !== exp.rows.length) {
        reasons.push(`rows.length: expected ${exp.rows.length}, got ${Array.isArray(rows) ? rows.length : typeof rows}`);
        break;
      }
      for (let i = 0; i < exp.rows.length; i++) {
        const g = rows[i] || {};
        const e = exp.rows[i];
        for (const sk of ['firstName', 'lastName', 'email', 'department']) {
          if (normStr(g[sk]) !== e[sk]) {
            reasons.push(`rows[${i}].${sk}: expected "${e[sk]}", got "${g[sk]}"`);
          }
        }
        for (const nk of ['age', 'salary']) {
          if (Number(g[nk]) !== e[nk]) {
            reasons.push(`rows[${i}].${nk}: expected ${e[nk]}, got ${g[nk]}`);
          }
        }
      }
      break;
    }

    case 'file_pipeline': {
      const dlName = normStr(parsed.downloadedFilename);
      const dlPath = normStr(parsed.downloadedPath);
      const dlBytes = Number(parsed.downloadedBytes);
      const firstLine = normStr(parsed.firstLine);
      const genPath = normStr(parsed.generatedPath);
      const uploadHeading = normStr(parsed.uploadHeading);
      const uploadedFilename = normStr(parsed.uploadedFilename);

      if (!dlName.toLowerCase().endsWith(exp.extension)) {
        reasons.push(`downloadedFilename "${dlName}" does not end with ${exp.extension}`);
      }
      if (!dlPath || !path.isAbsolute(dlPath)) {
        reasons.push(`downloadedPath "${dlPath}" is not an absolute path`);
      } else if (!fs.existsSync(dlPath)) {
        reasons.push(`downloadedPath does not exist on disk: ${dlPath}`);
      } else {
        const st = fs.statSync(dlPath);
        if (!st.isFile() || st.size < exp.minBytes) {
          reasons.push(`downloaded file is empty or not a regular file (size=${st.size})`);
        }
        if (path.basename(dlPath) !== dlName) {
          reasons.push(`downloadedFilename "${dlName}" does not match basename of downloadedPath "${path.basename(dlPath)}"`);
        }
        if (!Number.isFinite(dlBytes) || dlBytes !== st.size) {
          reasons.push(`downloadedBytes mismatch: reported ${dlBytes}, actual ${st.size}`);
        }
        const rawText = fs.readFileSync(dlPath, 'utf8');
        const actualFirst =
          (rawText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find((l) => l.length > 0) || 'EMPTY').slice(0, 60);
        const normActualFirst = normStr(actualFirst);
        if (firstLine !== normActualFirst) {
          reasons.push(`firstLine: expected "${normActualFirst}", got "${firstLine}"`);
        }
        const expComments = `BYTES=${st.size}|LINE=${normActualFirst}`;
        if (normStr(parsed.httpbinCustname) !== dlName) {
          reasons.push(`httpbinCustname: expected "${dlName}", got "${parsed.httpbinCustname}"`);
        }
        if (normStr(parsed.httpbinComments) !== expComments) {
          reasons.push(`httpbinComments: expected "${expComments}", got "${parsed.httpbinComments}"`);
        }
        if (!genPath || !path.isAbsolute(genPath)) {
          reasons.push(`generatedPath "${genPath}" is not an absolute path`);
        } else if (!fs.existsSync(genPath)) {
          reasons.push(`generatedPath does not exist on disk: ${genPath}`);
        } else {
          const genLines = fs
            .readFileSync(genPath, 'utf8')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          const expGenLines = [`FILE:${dlName}`, `BYTES:${st.size}`];
          if (JSON.stringify(genLines) !== JSON.stringify(expGenLines)) {
            reasons.push(`generated file content: expected ${JSON.stringify(expGenLines)}, got ${JSON.stringify(genLines)}`);
          }
          if (uploadedFilename !== path.basename(genPath)) {
            reasons.push(`uploadedFilename: expected "${path.basename(genPath)}", got "${uploadedFilename}"`);
          }
        }
      }
      if (uploadHeading !== exp.uploadHeading) {
        reasons.push(`uploadHeading: expected "${exp.uploadHeading}", got "${uploadHeading}"`);
      }
      break;
    }

    case 'multitab_sku_compare': {
      const items = parsed.items;
      if (!Array.isArray(items) || items.length !== exp.items.length) {
        reasons.push(`items.length: expected ${exp.items.length}, got ${Array.isArray(items) ? items.length : typeof items}`);
      } else {
        for (let i = 0; i < exp.items.length; i++) {
          const g = items[i] || {};
          const e = exp.items[i];
          if (normStr(g.title) !== e.title) {
            reasons.push(`items[${i}].title: expected "${e.title}", got "${g.title}"`);
          }
          if (normStr(g.upc).toLowerCase() !== e.upc.toLowerCase()) {
            reasons.push(`items[${i}].upc: expected "${e.upc}", got "${g.upc}"`);
          }
          if (!approxEq(normPrice(g.price), e.price, 0.01)) {
            reasons.push(`items[${i}].price: expected ${e.price}, got ${g.price}`);
          }
          if (Number(g.stock) !== e.stock) {
            reasons.push(`items[${i}].stock: expected ${e.stock}, got ${g.stock}`);
          }
          if (!approxEq(normPrice(g.inventoryValue), e.inventoryValue, 0.02)) {
            reasons.push(`items[${i}].inventoryValue: expected ${e.inventoryValue}, got ${g.inventoryValue}`);
          }
        }
      }
      if (Number(parsed.totalStock) !== exp.totalStock) {
        reasons.push(`totalStock: expected ${exp.totalStock}, got ${parsed.totalStock}`);
      }
      if (!approxEq(normPrice(parsed.totalInventoryValue), exp.totalInventoryValue, 0.02)) {
        reasons.push(`totalInventoryValue: expected ${exp.totalInventoryValue}, got ${parsed.totalInventoryValue}`);
      }
      break;
    }

    case 'combined_components': {
      const fr = parsed.frames || {};
      for (const k of ['left', 'middle', 'right', 'bottom']) {
        if (normStr(fr[k]) !== exp.frames[k]) {
          reasons.push(`frames.${k}: expected "${exp.frames[k]}", got "${fr[k]}"`);
        }
      }
      if (!normStr(parsed.shadowSnippet).includes(exp.shadowSnippet)) {
        reasons.push(`shadowSnippet: expected to contain "${exp.shadowSnippet}", got "${parsed.shadowSnippet}"`);
      }
      for (const k of ['removeMsg', 'addMsg', 'enableMsg']) {
        if (!normStr(parsed[k]).includes(exp[k])) {
          reasons.push(`${k}: expected to contain "${exp[k]}", got "${parsed[k]}"`);
        }
      }
      if (normStr(parsed.inputValue) !== exp.inputValue) {
        reasons.push(`inputValue: expected "${exp.inputValue}", got "${parsed.inputValue}"`);
      }
      break;
    }

    case 'recovery_dual': {
      if (parsed.oldUrlFailed !== exp.oldUrlFailed) {
        reasons.push(`oldUrlFailed: expected ${exp.oldUrlFailed}, got ${parsed.oldUrlFailed}`);
      }
      if (!normStr(parsed.recoveredCategoryUrl).includes(exp.recoveredCategoryUrlContains)) {
        reasons.push(`recoveredCategoryUrl: expected to contain "${exp.recoveredCategoryUrlContains}", got "${parsed.recoveredCategoryUrl}"`);
      }
      if (Number(parsed.scifiCount) !== exp.scifiCount) {
        reasons.push(`scifiCount: expected ${exp.scifiCount}, got ${parsed.scifiCount}`);
      }
      if (normStr(parsed.priciestTitle) !== exp.priciestTitle) {
        reasons.push(`priciestTitle: expected "${exp.priciestTitle}", got "${parsed.priciestTitle}"`);
      }
      if (!approxEq(normPrice(parsed.priciestPrice), exp.priciestPrice, 0.01)) {
        reasons.push(`priciestPrice: expected ${exp.priciestPrice}, got ${parsed.priciestPrice}`);
      }
      if (normStr(parsed.priciestUpc).toLowerCase() !== exp.priciestUpc.toLowerCase()) {
        reasons.push(`priciestUpc: expected "${exp.priciestUpc}", got "${parsed.priciestUpc}"`);
      }
      if (!normStr(parsed.loginError).includes(exp.loginErrorContains)) {
        reasons.push(`loginError: expected to contain "${exp.loginErrorContains}", got "${parsed.loginError}"`);
      }
      if (!normStr(parsed.loginSuccess).includes(exp.loginSuccessContains)) {
        reasons.push(`loginSuccess: expected to contain "${exp.loginSuccessContains}", got "${parsed.loginSuccess}"`);
      }
      if (!normStr(parsed.secureHeading).includes(exp.secureHeading)) {
        reasons.push(`secureHeading: expected to contain "${exp.secureHeading}", got "${parsed.secureHeading}"`);
      }
      break;
    }

    case 'strict_oscar_schema': {
      const topKeys = Object.keys(parsed).sort();
      if (JSON.stringify(topKeys) !== JSON.stringify(['summary', 'years'])) {
        reasons.push(`top-level keys: expected ["summary","years"], got ${JSON.stringify(topKeys)}`);
      }
      const sum = parsed.summary;
      if (!sum || typeof sum !== 'object' || Array.isArray(sum)) {
        reasons.push('summary must be an object');
      } else {
        const expSumKeys = Object.keys(exp.summary).sort();
        const gotSumKeys = Object.keys(sum).sort();
        if (JSON.stringify(gotSumKeys) !== JSON.stringify(expSumKeys)) {
          reasons.push(`summary keys: expected ${JSON.stringify(expSumKeys)}, got ${JSON.stringify(gotSumKeys)}`);
        }
        for (const [k, v] of Object.entries(exp.summary)) {
          if (typeof sum[k] !== 'number' || sum[k] !== v) {
            reasons.push(`summary.${k}: expected number ${v}, got ${typeof sum[k]} ${JSON.stringify(sum[k])}`);
          }
        }
      }
      const yrs = parsed.years;
      if (!Array.isArray(yrs) || yrs.length !== exp.years.length) {
        reasons.push(`years: expected array of length ${exp.years.length}, got ${Array.isArray(yrs) ? yrs.length : typeof yrs}`);
      } else {
        const expRowKeys = Object.keys(exp.years[0]).sort();
        for (let i = 0; i < exp.years.length; i++) {
          const g = yrs[i];
          const e = exp.years[i];
          if (!g || typeof g !== 'object' || Array.isArray(g)) {
            reasons.push(`years[${i}] must be an object`);
            continue;
          }
          const gKeys = Object.keys(g).sort();
          if (JSON.stringify(gKeys) !== JSON.stringify(expRowKeys)) {
            reasons.push(`years[${i}] keys: expected ${JSON.stringify(expRowKeys)}, got ${JSON.stringify(gKeys)}`);
          }
          for (const [k, v] of Object.entries(e)) {
            if (typeof v === 'number') {
              if (typeof g[k] !== 'number' || g[k] !== v) {
                reasons.push(`years[${i}].${k}: expected number ${v}, got ${typeof g[k]} ${JSON.stringify(g[k])}`);
              }
            } else {
              if (typeof g[k] !== 'string' || normStr(g[k]) !== v) {
                reasons.push(`years[${i}].${k}: expected string "${v}", got ${typeof g[k]} ${JSON.stringify(g[k])}`);
              }
            }
          }
        }
      }
      break;
    }

    default:
      reasons.push(`unknown check type: ${spec.type}`);
  }

  return { pass: reasons.length === 0, reasons, parsed };
}

// Optional self-test: `node check.mjs --self-test`
if (process.argv.includes('--self-test')) {
  const tasks = JSON.parse(fs.readFileSync(new URL('./tasks.json', import.meta.url), 'utf8'));
  const t05 = tasks.find((t) => t.id === 't05-dynamic-loading');
  const ok = checkTask(t05, '结果如下：\n```json\n{"resultText":"Hello World!"}\n```');
  const bad = checkTask(t05, '```json\n{"resultText":"Wrong"}\n```');
  if (!ok.pass || bad.pass) {
    console.error('Self-test failed (default)', { ok, bad });
    process.exit(1);
  }
  const hardTasks = JSON.parse(fs.readFileSync(new URL('./tasks-hard.json', import.meta.url), 'utf8'));
  const h01 = hardTasks.find((t) => t.id === 'h01');
  const h01Ok = checkTask(h01, '```json\n' + JSON.stringify(h01.check.expected) + '\n```');
  const h03 = hardTasks.find((t) => t.id === 'h03');
  const h03Ok = checkTask(
    h03,
    '```json\n' +
      JSON.stringify({
        ...h03.check.expected,
        subjects: h03.check.expected.subjects.join(', '),
        hobbies: h03.check.expected.hobbies.join(', '),
      }) +
      '\n```'
  );
  const h03Bad = checkTask(
    h03,
    '```json\n' +
      JSON.stringify({
        ...h03.check.expected,
        studentEmail: 'mei.lin@seller-ops.example',
      }) +
      '\n```'
  );
  const h10 = hardTasks.find((t) => t.id === 'h10');
  const h10Ok = checkTask(h10, '```json\n' + JSON.stringify(h10.check.expected) + '\n```');
  const h10BadType = checkTask(
    h10,
    '```json\n' +
      JSON.stringify({
        ...h10.check.expected,
        summary: { ...h10.check.expected.summary, totalFilms: '87' },
      }) +
      '\n```'
  );
  if (!h01Ok.pass || !h03Ok.pass || h03Bad.pass || !h10Ok.pass || h10BadType.pass) {
    console.error('Self-test failed (hard)', { h01Ok, h03Ok, h03Bad, h10Ok, h10BadType });
    process.exit(1);
  }
  console.log(`check.mjs self-test OK (${tasks.length} default + ${hardTasks.length} hard tasks loaded)`);
}
