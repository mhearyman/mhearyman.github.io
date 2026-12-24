/* BlueTube public website: the "Plan it for me" estimator.
   The same sums and wording as the app's Video Lab > Digitize > Plan it for me (backend/app/convert_plan.py);
   backend/tests/test_site_estimator.py checks that the two give the same answers.
   Everything runs in this browser tab. Nothing typed here is sent, saved or tracked. Prices are examples, not quotes. */
(function () {
  "use strict";
  var CHECKED = "December 2026", MAX_COUNT = 2000, TIME_VALUE = 3, ADAPTER = 45, BOX_TAPES = 15;
  var SHIP_ONE_WAY = 13, SHIP_ROUND_TRIP = 25, LOCAL_SHOP = 25, OVERHEAD = 1.25;
  // key, label, family, ship price, hours of video, can be done at home, storage GB
  var KINDS = [
    ["vhs", "VHS", "vcr", 20, 2.0, true, 8], ["vhsc", "VHS-C", "vcr", 22, 0.5, true, 2],
    ["betamax", "Betamax", "betamax", 30, 1.0, true, 4], ["video8", "Video8", "cam8", 22, 1.0, true, 4],
    ["hi8", "Hi8", "cam8", 22, 1.0, true, 4], ["digital8", "Digital8", "dv", 25, 1.0, true, 13],
    ["minidv", "MiniDV", "dv", 22, 1.0, true, 13], ["dvd", "Camcorder DVD", "dvd", 15, 0.5, true, 2],
    ["film8", "8mm or Super 8 film reel", "film", 35, 0.05, false, 2], ["film16", "16mm film reel", "film", 60, 0.05, false, 3]
  ].map(function (k) { return { key: k[0], label: k[1], family: k[2], ship: k[3], hours: k[4], diy: k[5], gb: k[6] }; });
  var BY_KEY = {}; KINDS.forEach(function (k) { BY_KEY[k.key] = k; });
  var FAMILIES = [
    ["vcr", "VHS player (VCR)", ["vhs", "vhsc"], 60], ["betamax", "Betamax player", ["betamax"], 200],
    ["cam8", "Video8 or Hi8 camcorder", ["video8", "hi8"], 150], ["dv", "MiniDV or Digital8 camcorder", ["digital8", "minidv"], 180],
    ["dvd", "computer with a DVD drive", ["dvd"], 25]
  ].map(function (f) { return { key: f[0], label: f[1], kinds: f[2], price: f[3] }; });
  var NOTES = {
    vhs: "The most common tape. Home players are easy to find and cheap, so this is the one most worth doing at home.",
    vhsc: "A small VHS tape. It plays in a normal VCR inside a $15 adapter.",
    betamax: "Players are rare and often broken. Companies charge extra. Usually best to ship.",
    video8: "Small camcorder tape. Needs the old camcorder, and those are getting hard to find.",
    hi8: "Small camcorder tape, a little sharper than Video8. Needs the old camcorder.",
    digital8: "Plays in a Digital8 camcorder, which also plays Hi8 and Video8. Old and hard to find.",
    minidv: "Already digital, so a copy loses nothing. Needs a camcorder with a FireWire port.",
    dvd: "Easy at home with a $25 DVD drive. Only discs you made yourself.",
    film8: "Film needs a special scanner. Ship it, and never run old film through a projector.",
    film16: "Film needs a special scanner. Ship it."
  };
  var NOTE_LINES = ["Prices are examples from companies' public price pages, not quotes. They change often.",
    "BlueTube storage price: to be decided. It is not in these totals."];

  function pyRound(x) { // Python's round(): halves go to the even number
    var f = Math.floor(x), d = x - f;
    if (d < 0.5) return f; if (d > 0.5) return f + 1; return f % 2 === 0 ? f : f + 1;
  }
  function round1(x) { // Python's round(x, 1): an exact tie like 31.25 goes to the even tenth
    var h = Math.round(x * 100);
    return (h / 100 === x && h % 10 === 5 && (x * 16) % 1 === 0) ? 2 * pyRound(h / 20) / 10 : Number(x.toFixed(1));
  }
  function sum(xs) { // compensated sum, like Python 3.12's sum(): keeps tiny float errors from tipping a rounding
    var t = 0, c = 0;
    xs.forEach(function (x) { var u = t + x; c += Math.abs(t) >= Math.abs(x) ? (t - u) + x : (x - u) + t; t = u; });
    return t + c;
  }
  function fmtH(x) { return Number.isInteger(x) ? String(x) : x.toFixed(1); }
  function boxesCost(items, roundTrip) { return items ? Math.ceil(items / BOX_TAPES) * (roundTrip ? SHIP_ROUND_TRIP : SHIP_ONE_WAY) : 0; }
  function hoursFor(kinds, c) {
    return round1(sum(kinds.map(function (k) { return c[k.key] * k.hours * (k.family === "dvd" ? 0.2 : OVERHEAD); })));
  }
  function noun(n) { return n !== 1 ? "s" : ""; }

  function estimate(counts, players, roundTrip, budget, hoursAvailable) {
    counts = counts || {}; players = players || {};
    if (roundTrip === undefined) roundTrip = true;
    var c = {}, p = {};
    KINDS.forEach(function (k) { c[k.key] = Math.max(0, Math.min(MAX_COUNT, Math.trunc(Number(counts[k.key]) || 0))); });
    FAMILIES.forEach(function (f) { var v = players[f.key]; p[f.key] = (v === "have" || v === "relative") ? v : "none"; });
    var have = KINDS.filter(function (k) { return c[k.key]; });
    var total = 0; KINDS.forEach(function (k) { total += c[k.key]; });
    var out = { checked: CHECKED, items: total, plans: [], advice: [], notes: NOTE_LINES.slice() };
    if (!total) { out.advice.push("Add how many tapes or reels you have to see what it would cost."); return out; }
    var gb = 0; have.forEach(function (k) { gb += c[k.key] * k.gb; });
    out.video_hours = round1(sum(have.map(function (k) { return c[k.key] * k.hours; }))); out.storage_gb = Math.ceil(gb);

    var home = have.filter(function (k) { return k.diy && (p[k.family] === "have" || p[k.family] === "relative"); });
    var sent = have.filter(function (k) { return home.indexOf(k) < 0; });

    function plan(key, title, homeKinds, local) {
      var shipKinds = have.filter(function (k) { return homeKinds.indexOf(k) < 0; });
      var nShip = 0; shipKinds.forEach(function (k) { nShip += c[k.key]; });
      var parts = [], gear = 0, shipTotal;
      if (homeKinds.length) { gear = ADAPTER; parts.push(["Capture adapter (one time)", gear]); }
      if (local) {
        shipTotal = nShip * LOCAL_SHOP;
        parts.push(["Local shop, " + nShip + " item" + noun(nShip), shipTotal]);
      } else {
        var fees = 0; shipKinds.forEach(function (k) { fees += c[k.key] * k.ship; });
        shipTotal = fees + boxesCost(nShip, roundTrip);
        if (nShip) {
          parts.push(["Company fees, " + nShip + " item" + noun(nShip), pyRound(fees)]);
          parts.push([roundTrip ? "Shipping, round trip" : "Shipping, one way", boxesCost(nShip, roundTrip)]);
        }
      }
      var hours = hoursFor(homeKinds, c), cost = pyRound(gear + shipTotal);
      return {
        key: key, title: title, cost: cost, hours: hours,
        parts: parts.map(function (x) { return { label: x[0], amount: pyRound(x[1]) }; }),
        home: homeKinds.map(function (k) { return { kind: k.label, count: c[k.key] }; }),
        sent: shipKinds.map(function (k) { return { kind: k.label, count: c[k.key] }; }),
        value_score: pyRound(cost + TIME_VALUE * hours),
        fits_budget: budget == null || cost <= budget, fits_time: hoursAvailable == null || hours <= hoursAvailable
      };
    }
    var plans = [plan("ship-all", "Ship everything", [], false)];
    if (home.length) plans.push(plan("mix", sent.length ? "Do some at home, ship the rest" : "Do it all at home", home, false));
    plans.push(plan("local", "Take it all to a local shop", [], true));
    out.plans = plans;
    function minBy(list, f) { return list.reduce(function (a, b) { return f(b) < f(a) ? b : a; }); }
    var ok = plans.filter(function (x) { return x.fits_budget && x.fits_time; }); if (!ok.length) ok = plans;
    out.cheapest = minBy(plans, function (x) { return x.cost; }).key;
    out.best_value = minBy(ok, function (x) { return x.value_score; }).key;
    if (!plans.some(function (x) { return x.fits_budget && x.fits_time; }))
      out.advice.push("None of these fit both your budget and your time, so the best match is shown. You can send fewer tapes now and the rest later.");

    var vhsN = c.vhs + c.vhsc, share = vhsN / total, vhsHours = hoursFor([BY_KEY.vhs, BY_KEY.vhsc], c);
    if (p.vcr === "relative" && vhsN && sent.length)
      out.advice.push("A relative with a VHS player can do the " + vhsN + " VHS tape" + noun(vhsN) + " (" + pyRound(share * 100) + "% of what you have), " +
        "and you ship only the older or harder types. That saves the most money, but it costs them about " + fmtH(vhsHours) +
        " hours. Ask first, and have them test one tape you don't mind losing.");
    else if (p.vcr === "relative" && vhsN)
      out.advice.push("A relative with a VHS player can do all of these. That is the cheapest way, but it takes about " + fmtH(vhsHours) + " hours of their time.");
    else if (vhsN && p.vcr === "none" && share >= 0.5 && vhsN >= 8)
      out.advice.push("Most of what you have is VHS. Ask around: someone in your family may still own a working VCR. If so, they could do the VHS and you would ship only the rest.");
    else if (vhsN && p.vcr === "none")
      out.advice.push("You have no VHS player, so shipping is the easy choice for a few tapes. Buying a used player and adapter (about $" + (FAMILIES[0].price + ADAPTER) +
        ") only pays off after roughly " + Math.ceil((FAMILIES[0].price + ADAPTER) / BY_KEY.vhs.ship) + " tapes, and it takes about " + fmtH(2 * OVERHEAD) +
        " hours of your time for each two-hour tape.");
    var hard = have.filter(function (k) { return k.family === "betamax" || k.family === "film"; });
    if (hard.length) {
      var names = {}; hard.forEach(function (k) { names[k.key !== "betamax" ? k.label.toLowerCase() : "Betamax"] = 1; });
      out.advice.push("Ship " + Object.keys(names).sort().join(" and ") + ": these need special machines, so a company is almost always the better and safer choice.");
    }
    var oldCam = have.filter(function (k) { return (k.family === "cam8" || k.family === "dv") && p[k.family] === "none"; });
    if (oldCam.length) out.advice.push("For " + oldCam.map(function (k) { return k.label; }).join(", ") + ", the camcorders are getting hard to find. Unless you own one, ship them.");
    if (sent.length && home.length) out.advice.push("Only tapes shipped away carry a risk of loss. Keep a list of what you sent, and use a tracked, insured kit.");
    out.advice.push(roundTrip === false
      ? "Round-trip shipping costs more but brings your originals back. One-way is cheaper, but your tapes are not returned, so choose it only for tapes you no longer need."
      : "Round-trip shipping brings your tapes back. One-way is about $12 a box cheaper, but ask the company first whether your originals come back.");
    var cheapest = Math.min.apply(null, plans.map(function (x) { return x.cost; }));
    if (budget != null && cheapest > budget) out.advice.push("Even the cheapest way costs about $" + cheapest + ", which is over your budget. Start with the tapes that matter most.");
    return out;
  }

  var api = { estimate: estimate, KINDS: KINDS, FAMILIES: FAMILIES, NOTES: NOTES };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.BlueTubePlanner = api;

  /* ---- The page ---- */
  var root = document.getElementById("planner");
  if (!root) return;
  var money = function (n) { return "$" + n.toLocaleString("en-US"); };
  var hoursText = function (h) { return h === 0 ? "none" : fmtH(h) + " hours"; };
  var STEPS = ["What you have", "Who has a player", "Money and time", "Your plan"];
  var st = { step: 0, counts: {}, players: {}, roundTrip: true, budget: "", hours: "" };
  var needed = function () {
    return FAMILIES.filter(function (f) { return f.kinds.some(function (k) { return (st.counts[k] || 0) > 0 && BY_KEY[k].family !== "film"; }); });
  };
  var total = function () { var t = 0; for (var k in st.counts) t += st.counts[k] || 0; return t; };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var a in (attrs || {})) {
      if (a === "class") e.className = attrs[a]; else if (a.slice(0, 2) === "on") e.addEventListener(a.slice(2), attrs[a]);
      else if (attrs[a] === true) e.setAttribute(a, ""); else if (attrs[a] !== false && attrs[a] != null) e.setAttribute(a, attrs[a]);
    }
    [].concat(kids == null ? [] : kids).forEach(function (n) { e.appendChild(typeof n === "string" ? document.createTextNode(n) : n); });
    return e;
  }
  function go(to) { st.step = to; render(); root.scrollIntoView({ behavior: "smooth", block: "start" }); }
  function next() { go(st.step === 0 && !needed().length ? 2 : st.step + 1); }
  function back() { go(st.step === 2 && !needed().length ? 0 : st.step - 1); }
  function num(v) { return String(v).trim() === "" ? null : Math.max(0, Number(v) || 0); }

  function render() {
    root.textContent = "";
    root.appendChild(el("h2", { id: "plan-title" }, "Plan it for me"));
    root.appendChild(el("p", { class: "muted" }, "Answer a few quick questions and see what each way would cost. Nothing is ordered, and nothing you type leaves this page."));
    root.appendChild(el("ol", { class: "planner-steps", "aria-label": "Steps" }, STEPS.map(function (s, i) {
      return el("li", { class: i === st.step ? "on" : i < st.step ? "done" : "" }, s);
    })));
    [stepCounts, stepPlayers, stepMoney, stepPlan][st.step]();
  }
  function setCount(k, n) { st.counts[k] = Math.max(0, Math.min(MAX_COUNT, n || 0)); }

  function stepCounts() {
    root.appendChild(el("h3", { class: "planner-q" }, "How many do you have?"));
    root.appendChild(el("p", { class: "muted small" }, "A rough count is fine. Leave the rest at 0."));
    var list = el("div", { class: "planner-kinds" });
    KINDS.forEach(function (k) {
      var input = el("input", { type: "number", min: "0", inputmode: "numeric", "aria-label": "How many " + k.label, value: String(st.counts[k.key] || 0),
        onchange: function () { setCount(k.key, parseInt(input.value, 10)); input.value = st.counts[k.key]; sync(); } });
      var step = function (d) { return function () { setCount(k.key, (st.counts[k.key] || 0) + d); input.value = st.counts[k.key]; sync(); }; };
      list.appendChild(el("div", { class: "planner-kind" }, [
        el("div", { class: "grow" }, [el("b", null, k.label), el("div", { class: "muted small" }, NOTES[k.key])]),
        el("div", { class: "planner-stepper" }, [
          el("button", { type: "button", class: "pbtn", "aria-label": "Fewer " + k.label, onclick: step(-1) }, "−"), input,
          el("button", { type: "button", class: "pbtn", "aria-label": "More " + k.label, onclick: step(1) }, "+")])]));
    });
    root.appendChild(list);
    var nextBtn = el("button", { class: "btn", onclick: next }, "Next"), hint = el("span", { class: "muted small" }, "");
    root.appendChild(el("div", { class: "planner-actions" }, [nextBtn, hint]));
    function sync() { nextBtn.disabled = !total(); hint.textContent = total() ? "" : "Add at least one tape or reel."; }
    sync();
  }
  function chips(options, current, pick) {
    return el("div", { class: "chips" }, options.map(function (o) {
      return el("button", { type: "button", class: "chip" + (current === o[0] ? " on" : ""), "aria-pressed": String(current === o[0]), onclick: function () { pick(o[0]); render(); } }, o[1]);
    }));
  }
  function stepPlayers() {
    root.appendChild(el("h3", { class: "planner-q" }, "Does anyone have a working player?"));
    root.appendChild(el("p", { class: "muted small" }, "A relative with an old machine can save you a lot. Film always goes to a company, so it is not asked about."));
    needed().forEach(function (f) {
      root.appendChild(el("div", { class: "planner-player" }, [el("b", null, f.label),
        chips([["have", "I have one that works"], ["relative", "A relative does"], ["none", "Nobody"]], st.players[f.key] || "none", function (v) { st.players[f.key] = v; })]));
    });
    root.appendChild(el("div", { class: "planner-actions" }, [el("button", { class: "btn ghost", onclick: back }, "Back"), el("button", { class: "btn", onclick: next }, "Next")]));
  }
  function stepMoney() {
    root.appendChild(el("h3", { class: "planner-q" }, "Money and time"));
    root.appendChild(el("p", { class: "muted small" }, "Both are optional. They only help pick the best match."));
    root.appendChild(el("label", { class: "planner-field" }, ["The most you want to spend, in dollars",
      el("input", { type: "number", min: "0", inputmode: "numeric", placeholder: "No limit", value: st.budget, oninput: function (e) { st.budget = e.target.value; } })]));
    root.appendChild(el("label", { class: "planner-field" }, ["Hours you or a relative could spend on tapes",
      el("input", { type: "number", min: "0", inputmode: "numeric", placeholder: "No limit", value: st.hours, oninput: function (e) { st.hours = e.target.value; } })]));
    root.appendChild(el("div", { class: "planner-field" }, ["Shipping", chips([[true, "Round trip: my tapes come back"], [false, "One way: cheaper, tapes not returned"]], st.roundTrip, function (v) { st.roundTrip = v; })]));
    root.appendChild(el("div", { class: "planner-actions" }, [el("button", { class: "btn ghost", onclick: back }, "Back"), el("button", { class: "btn", onclick: next }, "Show my plan")]));
  }
  function stepPlan() {
    var r = estimate(st.counts, st.players, st.roundTrip, num(st.budget), num(st.hours));
    var best = r.plans.filter(function (p) { return p.key === r.best_value; })[0], cheap = r.plans.filter(function (p) { return p.key === r.cheapest; })[0];
    if (best) root.appendChild(el("div", { class: "planner-pick" }, [el("b", null, "Best value: " + best.title + ". "),
      "About " + money(best.cost) + (best.hours ? " and " + hoursText(best.hours) + " of work" : "") + "." +
      (cheap && cheap.key !== best.key ? " The cheapest is “" + cheap.title + "” at " + money(cheap.cost) + "." : "")]));
    root.appendChild(el("div", { class: "planner-plans" }, r.plans.map(function (p) {
      var isBest = p.key === r.best_value, kids = [
        el("h3", null, isBest ? [p.title, el("span", { class: "planner-flag" }, "Best value")] : p.title),
        el("div", { class: "planner-total" }, money(p.cost)),
        el("div", { class: "muted small" }, p.hours ? hoursText(p.hours) + " of someone's time" : "No work at home"),
        el("ul", { class: "small" }, p.parts.map(function (x) { return el("li", null, x.label + ": " + money(x.amount)); }))];
      if (p.home.length) kids.push(el("p", { class: "small" }, [el("b", null, "At home: "), p.home.map(function (h) { return h.count + " " + h.kind; }).join(", ")]));
      if (p.sent.length) kids.push(el("p", { class: "small" }, [el("b", null, (p.key === "local" ? "Local shop" : "Shipped") + ": "), p.sent.map(function (h) { return h.count + " " + h.kind; }).join(", ")]));
      if (!p.fits_budget || !p.fits_time) kids.push(el("p", { class: "small warn" }, (!p.fits_budget ? "Over your budget. " : "") + (!p.fits_time ? "More hours than you have." : "")));
      return el("div", { class: "card planner-plan" + (isBest ? " best" : "") }, kids);
    })));
    root.appendChild(el("ul", { class: "planner-advice" }, r.advice.map(function (a) { return el("li", null, a); })));
    root.appendChild(el("p", { class: "planner-room" }, [el("b", null, "Room in BlueTube: "),
      "the finished files would need about " + r.storage_gb + " GB. BlueTube's own storage price is not decided yet, so it is not in these totals."]));
    root.appendChild(el("div", { class: "planner-join" }, [el("h3", null, "Start with the videos already on your phone"),
      el("p", null, "Old tapes are a project for another day. The photos and videos on your phone are at risk today, and there are usually thousands of them. " +
        "BlueTube (free for the first month) backs them up for you, and keeps saving new ones automatically. When you are ready for the tapes, the company you choose can send the finished files straight into your BlueTube library."),
      el("p", null, [el("a", { class: "btn", href: SIGNUP }, "Start your free month"), " ", el("a", { class: "btn ghost", href: "./#features" }, "See what BlueTube does")])]));
    root.appendChild(el("p", { class: "muted small" }, r.notes.join(" ") + " Checked " + r.checked + ". BlueTube does not sell or arrange these services, so you choose the company yourself."));
    root.appendChild(el("div", { class: "planner-actions" }, [el("button", { class: "btn ghost", onclick: function () { go(2); } }, "Change my answers"),
      el("button", { class: "btn ghost", onclick: function () { st.counts = {}; st.players = {}; go(0); } }, "Start over")]));
  }
  var SIGNUP = "https://bluetube-production-60319953.up.railway.app/login?signup=1";
  render();
})();
