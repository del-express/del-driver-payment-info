// Shared validation: runs in the browser AND in Apps Script (same rules both sides).
var DELV = (function () {
  var STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','PR','GU','VI','AS','MP'];
  var CLASSES = ['individual','ccorp','scorp','partnership','trust','llc','other'];
  var NAME_RE = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F][A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F \u0027\u2019\-]*$/;
  function s(v) { return v == null ? '' : String(v).trim(); }
  function sq(v) { return s(v).replace(/[\s\-]/g, ''); }          // remove spaces and dashes
  function allSame(d) { return /^(\d)\1+$/.test(d); }
  function abaOk(d) {
    var n = d.split('').map(Number);
    return (3 * (n[0] + n[3] + n[6]) + 7 * (n[1] + n[4] + n[7]) + (n[2] + n[5] + n[8])) % 10 === 0;
  }
  function tinCheck(type, d) {
    if (!/^\d{9}$/.test(d)) return 'Enter exactly 9 digits (numbers only).';
    if (allSame(d)) return 'This number does not look valid. Please check it.';
    if (type === 'EIN') {
      if (d.slice(0, 2) === '00') return 'An EIN cannot start with 00. Please check it.';
      return '';
    }
    if (d.charAt(0) === '9') { // ITIN
      var g = parseInt(d.slice(3, 5), 10);
      var ok = (g >= 50 && g <= 65) || (g >= 70 && g <= 88) || (g >= 90 && g <= 92) || (g >= 94 && g <= 99);
      return ok ? '' : 'This ITIN does not look valid (digits 4-5 are out of range). Please check it.';
    }
    if (d.slice(0, 3) === '000' || d.slice(0, 3) === '666') return 'An SSN cannot start with 000 or 666. Please check it.';
    if (d.slice(3, 5) === '00') return 'Digits 4-5 of an SSN cannot be 00. Please check it.';
    if (d.slice(5) === '0000') return 'The last 4 digits of an SSN cannot be 0000. Please check it.';
    return '';
  }
  function validate(x, today) {
    var e = {}, c = {};
    var v;
    // Phone: 10 digits (a leading +1 / 1 is accepted and removed)
    v = s(x.phone);
    if (!v) e.phone = 'Phone number is required.';
    else if (/[^\d\s()+\-.]/.test(v)) e.phone = 'Phone number can only contain digits, spaces, dashes and parentheses.';
    else {
      var p = v.replace(/\D/g, '');
      if (p.length === 11 && p.charAt(0) === '1') p = p.slice(1);
      if (p.length !== 10) e.phone = 'Phone number must be exactly 10 digits (example: 910 555 0123).';
      else if (!/^[2-9]/.test(p)) e.phone = 'Phone number cannot start with 0 or 1. Please check the area code.';
      else c.phone = p;
    }
    // Names: letters, spaces, hyphens, apostrophes
    ['lastName', 'firstName'].forEach(function (k) {
      var label = k === 'lastName' ? 'Last Name' : 'First Name';
      var t = s(x[k]).replace(/\s+/g, ' ');
      if (!t) e[k] = label + ' is required.';
      else if (t.length > 50) e[k] = label + ' is too long (max 50 characters).';
      else if (!NAME_RE.test(t)) e[k] = label + ' can only contain letters, spaces, hyphens (-) and apostrophes (\u2019).';
      else c[k] = t;
    });
    // Account type
    v = s(x.acctType);
    if (v !== 'Checking account' && v !== 'Savings Account') e.acctType = 'Please choose Checking or Savings.';
    else c.acctType = v;
    // Account number (4-17 digits) + confirm
    v = sq(x.acct);
    if (!v) e.acct = 'Account number is required.';
    else if (!/^\d+$/.test(v)) e.acct = 'Account number can only contain digits (no letters or symbols).';
    else if (v.length < 4 || v.length > 17) e.acct = 'Account number must be 4 to 17 digits. Use your bank account number, not your card number.';
    else if (allSame(v)) e.acct = 'This account number does not look valid. Please check it.';
    else c.acct = v;
    if (!sq(x.acct2)) e.acct2 = 'Please re-enter the account number.';
    else if (sq(x.acct2) !== sq(x.acct)) e.acct2 = 'Account numbers do not match. Please re-enter.';
    // Routing: exactly 9 digits + ABA checksum + confirm
    v = sq(x.rout);
    if (!v) e.rout = 'Routing number is required.';
    else if (!/^\d+$/.test(v)) e.rout = 'Routing number can only contain digits (no letters or symbols).';
    else if (v.length !== 9) e.rout = 'Routing number must be exactly 9 digits (you entered ' + v.length + ').';
    else if (!abaOk(v)) e.rout = 'This routing number is not valid (failed the bank check-digit test). Please check it against your check or bank app.';
    else c.rout = v;
    if (!sq(x.rout2)) e.rout2 = 'Please re-enter the routing number.';
    else if (sq(x.rout2) !== sq(x.rout)) e.rout2 = 'Routing numbers do not match. Please re-enter.';
    // W-9 Line 1 / Line 2
    v = s(x.w9name).replace(/\s+/g, ' ');
    if (!v) e.w9name = 'Name (W-9 line 1) is required.';
    else if (v.length > 100) e.w9name = 'Name is too long (max 100 characters).';
    else if (!/^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F][A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F .,\u0027\u2019\-]*$/.test(v)) e.w9name = 'Name can only contain letters, spaces, hyphens, apostrophes, periods and commas.';
    else c.w9name = v;
    v = s(x.w9biz).replace(/\s+/g, ' ');
    if (v) {
      if (v.length > 100) e.w9biz = 'Business name is too long (max 100 characters).';
      else if (!/^[A-Za-z0-9\u00C0-\u024F .,&\u0027\u2019\-\/]+$/.test(v)) e.w9biz = 'Business name has characters that are not allowed.';
      else c.w9biz = v;
    } else c.w9biz = '';
    // Tax classification
    v = s(x.taxclass);
    if (CLASSES.indexOf(v) < 0) e.taxclass = 'Please choose your federal tax classification.';
    else c.taxclass = v;
    c.llcclass = ''; c.otherclass = '';
    if (v === 'llc') {
      if (['C', 'S', 'P'].indexOf(s(x.llcclass)) < 0) e.llcclass = 'Please choose the LLC tax classification (C, S or P).';
      else c.llcclass = s(x.llcclass);
    }
    if (v === 'other') {
      var o = s(x.otherclass).replace(/\s+/g, ' ');
      if (!o) e.otherclass = 'Please describe your tax classification.';
      else if (o.length > 40 || !/^[A-Za-z0-9 .,&\u0027\-\/]+$/.test(o)) e.otherclass = 'Use up to 40 letters/numbers.';
      else c.otherclass = o;
    }
    // Address
    v = s(x.addr).replace(/\s+/g, ' ');
    if (!v) e.addr = 'Address is required.';
    else if (v.length < 5 || v.length > 80) e.addr = 'Address must be 5 to 80 characters.';
    else if (!/^[A-Za-z0-9\u00C0-\u024F .,#\u0027\u2019\-\/]+$/.test(v) || !/\d/.test(v)) e.addr = 'Enter a street address with a number (letters, numbers, spaces and . , # - / only).';
    else c.addr = v;
    v = s(x.city).replace(/\s+/g, ' ');
    if (!v) e.city = 'City is required.';
    else if (v.length > 40 || !/^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F .\u0027\u2019\-]*$/.test(v)) e.city = 'City can only contain letters, spaces, hyphens, periods and apostrophes.';
    else c.city = v;
    v = s(x.state).toUpperCase();
    if (!v) e.state = 'State is required.';
    else if (STATES.indexOf(v) < 0) e.state = 'Please choose a valid state.';
    else c.state = v;
    v = s(x.zip);
    if (!v) e.zip = 'ZIP code is required.';
    else if (!/^\d{5}(-\d{4})?$/.test(v)) e.zip = 'ZIP code must be 5 digits (or ZIP+4, like 28301-1234).';
    else c.zip = v;
    // TIN
    v = s(x.tintype);
    if (v !== 'SSN' && v !== 'EIN') e.tintype = 'Please choose SSN / ITIN or EIN.';
    else c.tintype = v;
    var t9 = sq(x.tin);
    if (!t9) e.tin = 'This number is required.';
    else if (/[^\d]/.test(t9)) e.tin = 'Use digits only (dashes and spaces are OK).';
    else {
      var te = tinCheck(c.tintype || 'SSN', t9);
      if (te) e.tin = te; else c.tin = t9;
    }
    if (!sq(x.tin2)) e.tin2 = 'Please re-enter the number.';
    else if (sq(x.tin2) !== t9) e.tin2 = 'Numbers do not match. Please re-enter.';
    // Certification / signature / date / confirmation
    if (x.cert !== true) e.cert = 'You must check the IRS certification box to continue.';
    if (x.signed !== true) e.sig = 'Please sign in the box above.';
    v = s(x.signdate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) e.signdate = 'Please enter the date.';
    else {
      var dd = (Date.parse(v + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000;
      if (isNaN(dd) || Math.abs(dd) > 1) e.signdate = 'The date must be today\u2019s date.';
      else c.signdate = v;
    }
    if (x.confirm !== true) e.confirm = 'Please confirm that your information is true and accurate.';
    var ok = true; for (var k in e) { ok = false; break; }
    return { ok: ok, errors: e, clean: c };
  }
  return { validate: validate, STATES: STATES, abaOk: abaOk };
})();
if (typeof module !== 'undefined') module.exports = DELV;

// Fills the official IRS Form W-9 (Rev. March 2024, fillable AcroForm) and returns PDF bytes.
var SIG_BOX = { x: 175, y: 186, w: 190, h: 24 };   // signature area (pdf points) next to "Signature of U.S. person"
var DATE_POS = { x: 412, y: 199 };
async function buildW9(PDFLib, fw9Bytes, c, sigPng) {
  var doc = await PDFLib.PDFDocument.load(fw9Bytes, { ignoreEncryption: true });
  var form = doc.getForm();
  var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  function clean(t) { // keep only characters Helvetica/WinAnsi can print
    return String(t || '').normalize('NFC').replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7E\u00A1-\u00FF]/g, '?');
  }
  function F(suffix) {
    var f = form.getFields().filter(function (x) { return x.getName().indexOf(suffix) === x.getName().length - suffix.length; })[0];
    if (!f) throw new Error('W-9 template field missing: ' + suffix);
    return f;
  }
  function T(suffix, val) { var f = F(suffix); f.setText(clean(val)); }
  function CB(idx) { form.getCheckBox('topmostSubform[0].Page1[0].Boxes3a-b_ReadOrder[0].c1_1[' + idx + ']').check(); }
  T('Page1[0].f1_01[0]', c.w9name);
  T('Page1[0].f1_02[0]', c.w9biz);
  var idx = { individual: 0, ccorp: 1, scorp: 2, partnership: 3, trust: 4, llc: 5, other: 6 }[c.taxclass];
  CB(idx);
  if (c.taxclass === 'llc') T('f1_03[0]', c.llcclass);
  if (c.taxclass === 'other') T('f1_04[0]', c.otherclass);
  T('Address_ReadOrder[0].f1_07[0]', c.addr);
  T('Address_ReadOrder[0].f1_08[0]', c.city + ', ' + c.state + ' ' + c.zip);
  if (c.tintype === 'SSN') {
    T('f1_11[0]', c.tin.slice(0, 3)); T('f1_12[0]', c.tin.slice(3, 5)); T('f1_13[0]', c.tin.slice(5));
  } else {
    T('f1_14[0]', c.tin.slice(0, 2)); T('f1_15[0]', c.tin.slice(2));
  }
  form.updateFieldAppearances(font);
  form.flatten();
  var page = doc.getPage(0);
  if (sigPng) {
    var img = await doc.embedPng(sigPng);
    var sc = Math.min(SIG_BOX.w / img.width, SIG_BOX.h / img.height);
    page.drawImage(img, { x: SIG_BOX.x, y: SIG_BOX.y, width: img.width * sc, height: img.height * sc });
  }
  var d = c.signdate.split('-');
  page.drawText(d[1] + '/' + d[2] + '/' + d[0], { x: DATE_POS.x, y: DATE_POS.y, size: 10, font: font, color: PDFLib.rgb(0, 0, 0) });
  doc.setTitle('Form W-9 - ' + clean(c.w9name));
  return await doc.save();
}


(function () {
  var SUBMIT_URL = 'REPLACE_ME';
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ['phone','lastName','firstName','acct','acct2','rout','rout2','w9name','w9biz','llcclass','otherclass','addr','city','state','zip','tin','tin2','signdate'];
  var TC_LABEL = { individual: 'Individual / sole proprietor', ccorp: 'C corporation', scorp: 'S corporation', partnership: 'Partnership', trust: 'Trust / estate', llc: 'LLC', other: 'Other' };
  var pdfBytes = null, pdfUrl = null, w9Touched = false, last = null;

  // ---- state list
  var st = $('state'); st.innerHTML = '<option value="">Select\u2026</option>' + DELV.STATES.map(function (s) { return '<option>' + s + '</option>'; }).join('');
  // ---- today's date (US Eastern)
  function today() { var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); return p; }
  $('signdate').value = today();
  // ---- no paste on the "enter twice" boxes
  ['acct2', 'rout2', 'tin2'].forEach(function (id) { ['paste', 'drop'].forEach(function (ev) { $(id).addEventListener(ev, function (e) { e.preventDefault(); showMsg(id, 'Please type it again instead of pasting.'); }); }); });
  // ---- digits only helpers (as they type)
  ['acct', 'acct2', 'rout', 'rout2', 'tin', 'tin2', 'zip'].forEach(function (id) {
    $(id).addEventListener('input', function () { var v = this.value.replace(/[^\d\-\s]/g, ''); if (v !== this.value) this.value = v; clearMsg(id); });
  });
  FIELDS.forEach(function (id) { $(id).addEventListener('input', function () { clearMsg(id); }); });
  // ---- prefill W-9 line 1 from the names above (until the driver edits it)
  $('w9name').addEventListener('input', function () { w9Touched = true; });
  function prefill() { if (!w9Touched) $('w9name').value = ($('firstName').value.trim() + ' ' + $('lastName').value.trim()).trim(); }
  $('firstName').addEventListener('input', prefill); $('lastName').addEventListener('input', prefill);
  // ---- class toggles
  function radio(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ''; }
  Array.prototype.forEach.call(document.querySelectorAll('input[type=radio]'), function (r) { r.addEventListener('change', function () {
    $('llcbox').hidden = radio('taxclass') !== 'llc'; $('otherbox').hidden = radio('taxclass') !== 'other'; clearMsg(r.name === 'acctType' ? 'acctType' : r.name); }); });
  $('cert').addEventListener('change', function () { clearMsg('cert'); }); $('confirm').addEventListener('change', function () { clearMsg('confirm'); });

  // ---- signature pad
  var cv = $('sig'), ctx = cv.getContext('2d'), drawing = false, ink = false, lastPt = null, minX, minY, maxX, maxY;
  function sizeCanvas() { var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; var keep = ink ? cv.toDataURL() : null; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1b4d';
    if (keep) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, r.width, r.height); }; im.src = keep; } }
  sizeCanvas(); window.addEventListener('resize', function () { if (!drawing) sizeCanvas(); });
  function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener('pointerdown', function (e) { e.preventDefault(); cv.setPointerCapture(e.pointerId); drawing = true; lastPt = pt(e); var p = lastPt;
    if (!ink) { minX = maxX = p.x; minY = maxY = p.y; } ink = true; clearMsg('sig'); ctx.beginPath(); ctx.arc(p.x, p.y, 1.3, 0, 6.3); ctx.fill(); });
  cv.addEventListener('pointermove', function (e) { if (!drawing) return; e.preventDefault(); var p = pt(e); ctx.beginPath(); ctx.moveTo(lastPt.x, lastPt.y); ctx.lineTo(p.x, p.y); ctx.stroke(); lastPt = p;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
  ['pointerup', 'pointercancel'].forEach(function (ev) { cv.addEventListener(ev, function () { drawing = false; }); });
  $('sigclear').addEventListener('click', function () { var r = cv.getBoundingClientRect(); ctx.clearRect(0, 0, r.width, r.height); ink = false; });
  function sigBlob() { // trimmed PNG bytes (transparent background)
    var d = window.devicePixelRatio || 1, pad = 4, x = Math.max(0, (minX - pad) * d), y = Math.max(0, (minY - pad) * d),
      w = Math.min(cv.width - x, (maxX - minX + 2 * pad) * d), h = Math.min(cv.height - y, (maxY - minY + 2 * pad) * d);
    var o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w)); o.height = Math.max(1, Math.round(h));
    o.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, o.width, o.height);
    var b64 = o.toDataURL('image/png').split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { bytes: u, dataUrl: 'data:image/png;base64,' + b64 };
  }

  // ---- messages
  function showMsg(id, t) { var m = $('m_' + id); if (m) m.textContent = t; var el = $(id); if (el && el.classList) el.classList.add('err'); }
  function clearMsg(id) { var m = $('m_' + id); if (m) m.textContent = ''; var el = $(id); if (el && el.classList) el.classList.remove('err'); $('m_form').textContent = ''; }
  function collect() {
    var o = {}; FIELDS.forEach(function (id) { o[id] = $(id).value; });
    o.acctType = radio('acctType'); o.taxclass = radio('taxclass'); o.tintype = radio('tintype');
    o.cert = $('cert').checked; o.confirm = $('confirm').checked; o.signed = ink; return o;
  }
  function showErrors(errs) {
    var first = null; Object.keys(errs).forEach(function (k) { showMsg(k, errs[k]); if (!first) first = k; });
    ['acctType', 'taxclass', 'tintype'].forEach(function (g) { if (errs[g]) $(g).classList.add('err'); });
    if (first) { var el = $(first) || $('m_' + first); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
  function clearAllErrors() { FIELDS.concat(['acctType', 'taxclass', 'tintype', 'cert', 'sig', 'confirm']).forEach(clearMsg); }

  // ---- Review
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function row(k, v, mono) { return '<tr><td>' + k + '</td><td' + (mono ? ' class="mono"' : '') + '>' + esc(v || '\u2014') + '</td></tr>'; }
  function fmtTin(t, type) { return type === 'EIN' ? t.slice(0, 2) + '-' + t.slice(2) : t.slice(0, 3) + '-' + t.slice(3, 5) + '-' + t.slice(5); }
  $('reviewBtn').addEventListener('click', async function () {
    clearAllErrors();
    var data = collect(), res = DELV.validate(data, today());
    if (!res.ok) { showErrors(res.errors); $('m_form').textContent = 'Please fix the items marked in red.'; return; }
    var btn = this; btn.disabled = true; btn.textContent = 'Preparing\u2026';
    try {
      var c = res.clean, sig = sigBlob();
      var buf = await (await fetch('fw9.pdf', { cache: 'force-cache' })).arrayBuffer();
      pdfBytes = await buildW9(PDFLib, new Uint8Array(buf), c, sig.bytes);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      pdfUrl = URL.createObjectURL(new Blob([pdfBytes], { type: 'application/pdf' }));
      last = { data: data, clean: c };
      var h = '<h3>Payment information</h3><table>' + row('Phone Number', c.phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3')) + row('Last Name', c.lastName) + row('First Name', c.firstName) + row('Account Type', c.acctType) + row('Account Number', c.acct, true) + row('Routing Number', c.rout, true) + '</table>';
      h += '<h3>W-9</h3><table>' + row('Line 1 \u2013 Name', c.w9name) + row('Line 2 \u2013 Business name', c.w9biz) + row('Tax classification', TC_LABEL[c.taxclass] + (c.llcclass ? ' (' + c.llcclass + ')' : '') + (c.otherclass ? ': ' + c.otherclass : '')) + row('Address', c.addr) + row('City, State ZIP', c.city + ', ' + c.state + ' ' + c.zip) + row(c.tintype === 'EIN' ? 'EIN' : 'SSN / ITIN', fmtTin(c.tin, c.tintype), true) + row('IRS certification', 'Checked (under penalties of perjury)') + row('Date', c.signdate) + '<tr><td>Signature</td><td><img class="sg" alt="Your signature" src="' + sig.dataUrl + '"></td></tr></table>';
      $('reviewbody').innerHTML = h; $('pdfframe').src = pdfUrl;
      $('formview').hidden = true; $('reviewview').hidden = false; $('paycycle').scrollIntoView({ behavior: 'smooth' });
    } catch (err) { $('m_form').textContent = 'Could not prepare your W-9. Please try again or use a different browser. (' + (err && err.message ? err.message.slice(0, 80) : 'error') + ')'; }
    btn.disabled = false; btn.textContent = 'Review';
  });
  $('openpdf').addEventListener('click', function () { if (pdfUrl) window.open(pdfUrl, '_blank'); });
  $('editBtn').addEventListener('click', function () { $('reviewview').hidden = true; $('formview').hidden = false; $('pdfframe').src = 'about:blank'; $('m_submit').textContent = ''; $('formview').scrollIntoView(); });

  // ---- Submit
  function b64(u) { var s = '', ch = 0x8000; for (var i = 0; i < u.length; i += ch) s += String.fromCharCode.apply(null, u.subarray(i, i + ch)); return btoa(s); }
  $('submitBtn').addEventListener('click', async function () {
    var btn = this; $('m_submit').textContent = ''; if (!last) return;
    btn.disabled = true; btn.textContent = 'Submitting\u2026';
    var d = last.data, payload = { phone: d.phone, lastName: d.lastName, firstName: d.firstName, acctType: d.acctType, acct: d.acct, acct2: d.acct2, rout: d.rout, rout2: d.rout2,
      w9name: d.w9name, w9biz: d.w9biz, taxclass: d.taxclass, llcclass: d.llcclass, otherclass: d.otherclass, addr: d.addr, city: d.city, state: d.state, zip: d.zip,
      tintype: d.tintype, tin: d.tin, tin2: d.tin2, cert: d.cert, signed: true, signdate: d.signdate, confirm: d.confirm, website: document.querySelector('[name=website]').value, pdf: b64(pdfBytes) };
    var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 90000);
    try {
      var r = await fetch(SUBMIT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow', signal: ctl.signal });
      var j = await r.json();
      if (j && j.ok) {
        ['acct','acct2','rout','rout2','tin','tin2','phone'].forEach(function (id) { $(id).value = ''; }); ink = false; pdfBytes = null; last = null; $('reviewbody').innerHTML = '';
        if (pdfUrl) URL.revokeObjectURL(pdfUrl); $('pdfframe').src = 'about:blank';
        $('f').hidden = true; $('paycycle').hidden = true; $('done').hidden = false; window.scrollTo(0, 0);
      } else if (j && j.errors) {
        $('reviewview').hidden = true; $('formview').hidden = false; showErrors(j.errors); $('m_form').textContent = 'Please fix the items marked in red, then Review again.';
      } else { $('m_submit').textContent = (j && j.error) ? j.error : 'Submission failed. Please try again.'; }
    } catch (e) { $('m_submit').textContent = 'Could not reach the server. Check your connection and tap Confirm & Submit again. (Do not submit twice if you already saw the success page.)'; }
    clearTimeout(to); btn.disabled = false; btn.textContent = 'Confirm & Submit';
  });
})();
