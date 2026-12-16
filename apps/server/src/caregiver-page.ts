// The page a caregiver link opens (/c/<token>): no app, no account. One file, the same for every link: its script
// reads the token from the address and asks /c/<token>/data, so nothing about the household is in the HTML. Drawn
// like Today (the `ui` skill): the since strip, three big buttons (a bottle, a diaper, a sleep), Coming up. Colors are the app's palette
// (apps/mobile/src/ui/palette.ts), light and dark by the visitor's setting; type is Allo, served from public/fonts.
// Glyphs are Sprig's own, copied from apps/mobile/src/ui/glyphs.ts.

/** Glyph paths from apps/mobile/src/ui/glyphs.ts; `second` parts take the second color (both: pee then poop). */
const GLYPHS: Record<string, { d: string; second?: true }[]> = {
  nursing: [
    {
      d: 'M7.4 2.5C7.55 5.4 9.25 7.3 11.95 8.9C14.55 10.4 17.35 11.9 18 14.4C17.6 17.6 15.05 19.1 12.05 19.1C10.25 19.1 8.35 18.8 6.75 17.7',
    },
    { d: 'M11.05 19.1C10.2 19.85 9.85 20.75 9.85 21.85' },
  ],
  bottle: [
    { d: 'M9.75 6.25C9.75 4 10.75 2.75 12 2.75S14.25 4 14.25 6.25' },
    { d: 'M6.75 7.25a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v1.25a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1Z' },
    {
      d: 'M7.75 9.5h8.5v2.25c0 1-1 1.5-1 2.5s1 1.5 1 2.5v1.5a2.75 2.75 0 0 1-2.75 2.75h-3a2.75 2.75 0 0 1-2.75-2.75v-1.5c0-1 1-1.5 1-2.5s-1-1.5-1-2.5Z',
    },
  ],
  diaper: [
    { d: 'M5 5.75h14a2 2 0 0 1 2 2v1.5a9 9 0 0 1-18 0V7.75a2 2 0 0 1 2-2Z' },
    { d: 'M3 10.25h3.5M21 10.25h-3.5' },
  ],
  pee: [
    {
      d: 'M12 3c-.85 1.04-6.63 7.01-6.63 11.37a6.63 6.63 0 0 0 13.26 0c0-4.36-5.78-10.33-6.63-11.37Z',
    },
  ],
  poop: [
    {
      d: 'M6.35 19.53h11.29a2.35 2.35 0 0 0 0-4.71h-1.41a2.12 2.12 0 0 0 0-4.24h-1.88C14.35 7.29 12.94 5.41 11.06 4.47c.56 1.69-1.41 3.39-1.41 6.12h-1.88a2.12 2.12 0 0 0 0 4.24H6.35a2.35 2.35 0 0 0 0 4.71Z',
    },
  ],
  both: [
    {
      d: 'M10.11 5.73C9.18 4.52 8.3 3.53 8 3C7.29 4.28 3.25 8.1 3.25 11.5A4.75 4.75 0 0 0 5.52 15.55',
    },
    {
      d: 'M11.63 21H18.38a2.63 2.63 0 0 0 0-5.25H17.38a2.38 2.38 0 0 0 0-4.75H16.95C16.95 8.03 16 6.35 14.35 5.5c.5 1.52-1.1 3.05-1.1 5.5H12.88a2.38 2.38 0 0 0 0 4.75H11.63a2.63 2.63 0 0 0 0 5.25Z',
      second: true,
    },
  ],
  medicine: [{ d: 'M4.25 13.75 13.75 4.25a4.24 4.24 0 0 1 6 6L10.25 19.75a4.24 4.24 0 0 1-6-6Z' }, { d: 'M9 9l6 6' }],
  bell: [
    { d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 1.5h-15Z' },
    { d: 'M10.25 19.75a1.75 1.75 0 0 0 3.5 0' },
    { d: 'M12 2.75V5' },
  ],
  check: [{ d: 'M3.5 12.5l6 6L20.5 5.5' }],
  sleep: [{ d: 'M21 14.14A8.79 8.79 0 0 1 9.86 3a9.15 9.15 0 1 0 11.14 11.14Z' }],
};

const CSS = `
@font-face { font-family: Allo; src: url('/fonts/AlloVariable.ttf') format('truetype'); font-weight: 100 900; font-display: swap; }
:root {
	--ink: #15181c; --secondary: #5e656d; --paper: #ffffff; --wash: #f2f3f4; --hairline: #dfe2e5;
	--pine: #007a5e; --amber: #b75905; --rain: #0066b3; --bark: #6e5540; --heather: #a8457f; --iris: #4e388a; --dusk: #1e40b8;
	color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
	:root {
		--ink: #f1f3f5; --secondary: #a3aab2; --paper: #111316; --wash: #1f2328; --hairline: #2f343a;
		--pine: #2fc79b; --amber: #f59749; --rain: #5bb4f0; --bark: #c4a182; --heather: #ee8fc6; --iris: #cfbcff; --dusk: #7088ff;
	}
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: Allo, ui-rounded, system-ui, sans-serif; font-size: 17px; line-height: 1.35; -webkit-tap-highlight-color: transparent; }
main { width: min(560px, 100% - 40px); margin: 0 auto; padding: 28px 0 120px; }
h1 { font-size: 34px; font-weight: 700; margin: 0; letter-spacing: -0.01em; }
h2 { font-size: 22px; font-weight: 700; margin: 0; }
.sub { color: var(--secondary); font-size: 15px; margin: 2px 0 0; }
.hairline { height: 1px; background: var(--hairline); margin: 20px 0 18px; border: 0; }
.figures { font-variant-numeric: tabular-nums; }
svg.g { width: 1em; height: 1em; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.strip { display: flex; margin-top: 22px; }
.col { flex: 1; min-width: 0; }
.col + .col { border-left: 1px solid var(--hairline); padding-left: 16px; }
.figure { font-size: 34px; font-weight: 600; line-height: 1.15; }
.line { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 600; }
.note { color: var(--secondary); font-size: 13px; margin-top: 2px; }
.tiles { display: flex; gap: 8px; }
button { font: inherit; color: inherit; border: 0; cursor: pointer; touch-action: manipulation; }
button:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.tile { flex: 1; min-height: 96px; border-radius: 16px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 20px; font-weight: 600; }
.tile svg.g { font-size: 28px; }
.solid-heather { background: var(--heather); color: var(--paper); }
.solid-iris { background: var(--iris); color: var(--paper); }
.solid-dusk { background: var(--dusk); color: var(--paper); }
/* A running timer is ink, as on Today. */
.solid-ink { background: var(--ink); color: var(--paper); }
.tile .running { font-size: 15px; font-weight: 500; opacity: 0.8; }
.tint { color: var(--c); background: color-mix(in srgb, var(--c) 14%, var(--paper)); }
.wash { background: var(--wash); }
.choices { margin-top: 8px; display: none; flex-wrap: wrap; gap: 8px; }
.choices.open { display: flex; }
.choice { flex: 1 1 calc(25% - 8px); min-width: 64px; min-height: 52px; border-radius: 10px; display: flex; align-items: center; justify-content: center; gap: 6px; font-weight: 600; }
.choice svg.g { font-size: 20px; }
.prompt { width: 100%; color: var(--secondary); font-size: 13px; margin: 4px 0 0; }
.row { display: flex; align-items: center; gap: 10px; padding: 11px 0; }
.row + .row { border-top: 1px solid var(--hairline); }
.badge { width: 44px; height: 44px; border-radius: 22px; background: var(--wash); display: flex; align-items: center; justify-content: center; flex: none; }
.badge svg.g { font-size: 22px; }
.title { font-size: 15px; font-weight: 600; }
.detail { color: var(--secondary); font-size: 13px; }
.time { margin-left: auto; font-weight: 600; white-space: nowrap; }
.empty { color: var(--secondary); font-size: 15px; margin: 6px 0 0; }
.toast { position: fixed; left: 50%; bottom: max(20px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(520px, 100% - 32px); background: var(--ink); color: var(--paper); border-radius: 16px; padding: 10px 10px 10px 18px; display: none; align-items: center; gap: 12px; font-weight: 600; }
.toast.open { display: flex; }
.toast button { margin-left: auto; background: transparent; color: var(--paper); min-height: 44px; padding: 0 12px; font-weight: 700; text-decoration: underline; }
.message { margin-top: 40px; }
.message p { color: var(--secondary); }
.retry { margin-top: 8px; min-height: 48px; padding: 0 22px; border-radius: 10px; background: var(--ink); color: var(--paper); font-weight: 600; }
footer { margin-top: 32px; color: var(--secondary); font-size: 13px; }
[hidden] { display: none !important; }
`;

/** Runs in the caregiver's browser. Plain script (no template literals), so it can sit inside this template. */
const SCRIPT = String.raw`
(function () {
	"use strict";
	var GLYPHS = __GLYPHS__;
	var token = location.pathname.split("/")[2] || "";
	var base = "/c/" + token;
	var view = null;
	var timer = null;
	var undoTimer = null;
	var lastLogged = null;
	var $ = function (id) { return document.getElementById(id); };
	var MIN = 60000, HOUR = 3600000;
	var oz = /^en-(US|LR|MM)$/i.test(navigator.language || "");

	function glyph(name, color, second) {
		var svg = '<svg class="g" viewBox="0 0 24 24" aria-hidden="true">';
		(GLYPHS[name] || []).forEach(function (p) {
			var c = p.second ? second : color;
			svg += '<path d="' + p.d + '"' + (c ? ' style="stroke:' + c + '"' : "") + "/>";
		});
		return svg + "</svg>";
	}
	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text != null) e.textContent = text;
		return e;
	}
	function time(t) { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
	function day(t) { return new Date(t).toLocaleDateString([], { month: "short", day: "numeric" }); }
	function when(t, now) {
		var d = new Date(t), n = new Date(now);
		var today = d.toDateString() === n.toDateString();
		var tomorrow = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).toDateString() === d.toDateString();
		return (today ? "" : tomorrow ? "Tomorrow " : day(t) + ", ") + time(t);
	}
	/** "0m", "25m", "1h 20m", "1d 6h", like Today's since strip. */
	function since(at, now) {
		var total = Math.floor(Math.max(0, now - at) / MIN);
		var d = Math.floor(total / 1440), h = Math.floor(total / 60), m = total % 60;
		if (d >= 1) return d + "d" + (h % 24 ? " " + (h % 24) + "h" : "");
		if (h === 0) return m + "m";
		return m === 0 ? h + "h" : h + "h " + m + "m";
	}
	function mL(amount) { return oz ? Math.round((amount / 29.5735) * 2) / 2 + " oz" : Math.round(amount) + " mL"; }

	function show(state) {
		["loading", "content", "gone", "offline"].forEach(function (id) { $(id).hidden = id !== state; });
	}

	function load() {
		return fetch(base + "/data", { cache: "no-store" })
			.then(function (r) {
				if (r.status === 404) { view = null; show("gone"); return; }
				if (!r.ok) throw new Error(String(r.status));
				return r.json().then(function (v) { view = v; view.skew = Date.now() - v.now; render(); show("content"); });
			})
			.catch(function () { if (!view) show("offline"); });
	}

	function render() {
		if (!view) return;
		var now = Date.now();
		var name = view.baby.name || "Baby";
		document.title = name + " · Sprig";
		$("name").textContent = name;
		$("for").textContent = "Shared with " + view.caregiver + " until " + day(view.expiresAt);

		var entries = view.entries;
		var feeds = entries.filter(function (e) { return e.kind === "feed" || e.kind === "bottle"; });
		var lastFeed = feeds[feeds.length - 1];
		var running = lastFeed && lastFeed.kind === "feed" && lastFeed.endAt == null;
		var feedCol = $("feed");
		feedCol.innerHTML = "";
		if (!lastFeed) {
			feedCol.append(el("div", "figure figures", "—"), line("since feed", null), el("div", "note", "None in 2 days"));
		} else {
			var bottle = lastFeed.kind === "bottle";
			feedCol.append(
				el("div", "figure figures", running ? "Now" : since(lastFeed.at, now)),
				line(running ? "feeding" : "since feed", bottle ? glyph("bottle", "var(--heather)") : glyph("nursing")),
				el("div", "note", (running ? "Started " : bottle ? "Bottle at " : "At ") + time(lastFeed.at) + (bottle && lastFeed.amountML ? " · " + mL(lastFeed.amountML) : "")),
			);
		}

		var diapers = entries.filter(function (e) { return e.kind === "diaper"; });
		var lastDiaper = diapers[diapers.length - 1];
		var diaperCol = $("diaper");
		diaperCol.innerHTML = "";
		if (!lastDiaper) {
			diaperCol.append(el("div", "figure figures", "—"), line("since diaper", null), el("div", "note", "None in 2 days"));
		} else {
			var what = lastDiaper.pee && lastDiaper.poop ? "pee and poop" : lastDiaper.pee ? "pee" : lastDiaper.poop ? "poop" : "dry";
			var g = lastDiaper.pee && lastDiaper.poop ? glyph("both", "var(--rain)", "var(--bark)") : lastDiaper.pee ? glyph("pee", "var(--rain)") : lastDiaper.poop ? glyph("poop", "var(--bark)") : glyph("diaper", "var(--iris)");
			diaperCol.append(el("div", "figure figures", since(lastDiaper.at, now)), line("since diaper", g), el("div", "note", "At " + time(lastDiaper.at) + " · " + what));
		}
		renderSleep(now);
		renderComingUp(now);
	}

	/** The baby's running sleep, whoever started it: the newest sleep with no length yet. */
	function runningSleep() {
		var sleeps = view.entries.filter(function (e) { return e.kind === "sleep" && e.durationSeconds == null; });
		return sleeps[sleeps.length - 1] || null;
	}

	/** The Sleep tile: Sleep, or while the baby sleeps, how long and Woke up. A running timer is ink, as on Today. */
	function renderSleep(now) {
		var tile = $("log-sleep");
		var running = runningSleep();
		tile.innerHTML = "";
		if (running) {
			tile.className = "tile solid-ink";
			tile.append(el("span", "running figures", "Asleep " + since(running.at, now)), "Woke up");
			tile.removeAttribute("aria-expanded");
			tile.setAttribute("aria-label", "Woke up: end the sleep that began at " + time(running.at));
		} else {
			tile.className = "tile solid-dusk";
			tile.innerHTML = glyph("sleep");
			tile.append("Sleep");
			tile.setAttribute("aria-expanded", String($("sleep-choices").classList.contains("open")));
			tile.setAttribute("aria-label", "Log a sleep");
		}
	}

	/** Ends the running sleep now. It shows at once; a failed save takes it back and says so. */
	function wake(sleep) {
		closeChoices();
		var at = Date.now();
		sleep.durationSeconds = Math.round((at - sleep.at) / 1000);
		render();
		post("/wake", { id: sleep.id }).then(function (r) {
			if (r.status === 404) { show("gone"); return; }
			if (!r.ok) throw new Error(String(r.status));
			lastLogged = null;
			toast("Woke up after " + since(sleep.at, at), false);
			load();
		}).catch(function () {
			sleep.durationSeconds = null;
			render();
			toast("Couldn't save. Check the connection and try again.", false);
		});
	}

	function line(text, g) {
		var e = el("div", "line");
		if (g) e.innerHTML = g;
		e.append(text);
		return e;
	}

	/** A medicine on a schedule: its due times from now on (local time, inside its course) and whether the last one
	 * was given. Mirrors packages/shared/src/doses.ts: a dose counts for the due time whose window, halfway to the
	 * times either side, holds it. */
	function startOfDay(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
	function addDays(t, n) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); }
	function readTimes(cell) {
		try {
			var list = JSON.parse(cell || "[]");
			return Array.isArray(list) ? list.filter(function (m) { return Number.isInteger(m) && m >= 0 && m < 1440; }).sort(function (a, b) { return a - b; }) : [];
		} catch (e) { return []; }
	}
	function dueTimes(m, from, to) {
		var times = readTimes(m.times);
		if (!times.length) return [];
		var start = startOfDay(m.startDay != null ? m.startDay : m.createdAt);
		var end = typeof m.days === "number" && m.days >= 1 ? addDays(start, Math.round(m.days)) : null;
		var out = [];
		for (var d = Math.max(startOfDay(from), start); d < to && (end === null || d < end); d = addDays(d, 1)) {
			times.forEach(function (min) {
				var dd = new Date(d), at = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate(), 0, min).getTime();
				if (at >= from && at < to) out.push(at);
			});
		}
		return out;
	}

	function renderComingUp(now) {
		var items = [];
		view.reminders.forEach(function (r) {
			if (r.at >= now - HOUR) items.push({ at: r.at, glyph: "bell", title: r.title, detail: r.at < now ? "Was due" : "Reminder" });
		});
		view.medicines.forEach(function (m) {
			var due = dueTimes(m, now - 3 * 24 * HOUR, now + 3 * 24 * HOUR);
			var doses = view.entries.filter(function (e) { return e.kind === "medicine" && e.name.trim().toLowerCase() === m.name.trim().toLowerCase(); }).map(function (e) { return e.at; });
			due.forEach(function (at, i) {
				var before = i > 0 ? (at - due[i - 1]) / 2 : i + 1 < due.length ? (due[i + 1] - at) / 2 : 12 * HOUR;
				var after = i + 1 < due.length ? (due[i + 1] - at) / 2 : before;
				if (now >= at + after || at > now + 24 * HOUR) return;
				var given = doses.filter(function (t) { return t >= at - before && t < at + after; })[0];
				items.push({ at: at, glyph: "medicine", title: m.name + (m.dose ? " · " + m.dose : ""), detail: given ? "Given at " + time(given) : at < now ? "Due now" : "Due", done: !!given });
			});
		});
		items.sort(function (a, b) { return a.at - b.at; });
		var list = $("upcoming");
		list.innerHTML = "";
		$("upcoming-sub").textContent = items.length ? "Next 24 hours" : "Nothing in the next 24 hours";
		items.slice(0, 8).forEach(function (item) {
			var row = el("div", "row");
			var badge = el("div", "badge");
			badge.innerHTML = glyph(item.done ? "check" : item.glyph);
			var text = el("div");
			text.append(el("div", "title", item.title), el("div", "detail", item.detail));
			row.append(badge, text, el("div", "time figures", when(item.at, now)));
			list.append(row);
		});
	}

	function uuid() {
		if (crypto.randomUUID) return crypto.randomUUID().toLowerCase();
		var b = crypto.getRandomValues(new Uint8Array(16));
		b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
		var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
		return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
	}

	function post(path, body) {
		return fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
	}

	/** Logs now. The entry shows at once; a failed save takes it back and says so. */
	function log(body, said) {
		closeChoices();
		body.id = uuid();
		try { var zone = Intl.DateTimeFormat().resolvedOptions().timeZone; if (zone) body.zone = zone; } catch (e) {}
		var entry = Object.assign({ at: Date.now(), deleted: false, note: "", loggedByName: view.caregiver }, body);
		view.entries.push(entry);
		render();
		post("/log", body).then(function (r) {
			if (r.status === 404) { show("gone"); return; }
			if (!r.ok) throw new Error(String(r.status));
			lastLogged = body.id;
			toast(said, true);
			load();
		}).catch(function () {
			view.entries = view.entries.filter(function (e) { return e.id !== body.id; });
			render();
			toast("Couldn't save. Check the connection and try again.", false);
		});
	}

	function undo() {
		var id = lastLogged;
		if (!id) return;
		lastLogged = null;
		$("toast").classList.remove("open");
		view.entries = view.entries.filter(function (e) { return e.id !== id; });
		render();
		post("/undo", { id: id }).then(function (r) {
			if (!r.ok) throw new Error(String(r.status));
			toast("Taken back", false);
		}).catch(function () { toast("Couldn't undo. Try again in a moment.", false); load(); });
	}

	function toast(text, canUndo) {
		$("toast-text").textContent = text;
		$("undo").hidden = !canUndo;
		$("toast").classList.add("open");
		clearTimeout(undoTimer);
		undoTimer = setTimeout(function () { $("toast").classList.remove("open"); if (canUndo) lastLogged = null; }, canUndo ? 10000 : 4000);
	}

	function closeChoices() {
		["feed-choices", "diaper-choices", "sleep-choices"].forEach(function (id) { $(id).classList.remove("open"); });
		$("log-feed").setAttribute("aria-expanded", "false");
		$("log-diaper").setAttribute("aria-expanded", "false");
		$("log-sleep").setAttribute("aria-expanded", "false");
	}
	function toggle(button, panel) {
		var open = !$(panel).classList.contains("open");
		closeChoices();
		if (open) { $(panel).classList.add("open"); $(button).setAttribute("aria-expanded", "true"); }
	}

	function setUp() {
		$("log-feed").insertAdjacentHTML("afterbegin", glyph("bottle"));
		$("log-diaper").insertAdjacentHTML("afterbegin", glyph("diaper"));
		$("log-feed").onclick = function () { toggle("log-feed", "feed-choices"); };
		$("log-diaper").onclick = function () { toggle("log-diaper", "diaper-choices"); };
		$("log-sleep").onclick = function () {
			var running = runningSleep();
			if (running) wake(running);
			else toggle("log-sleep", "sleep-choices");
		};

		var sleep = $("sleep-choices");
		[0, 10, 20, 30].forEach(function (m, i) {
			var b = el("button", "choice " + (i === 0 ? "solid-dusk" : "wash"), m === 0 ? "Now" : m + " min");
			b.setAttribute("aria-label", m === 0 ? "Asleep just now" : "Asleep " + m + " minutes ago");
			b.onclick = function () {
				var at = Date.now() - m * MIN;
				log({ kind: "sleep", at: at }, "Asleep since " + time(at));
			};
			sleep.append(b);
		});

		var feed = $("feed-choices");
		var amounts = oz ? [1, 2, 3, 4, 5, 6] : [30, 60, 90, 120, 150, 180];
		amounts.forEach(function (a) {
			var b = el("button", "choice tint figures", oz ? a + " oz" : a + " mL");
			b.style.setProperty("--c", "var(--heather)");
			b.onclick = function () {
				var amountML = oz ? Math.round(a * 29.5735 * 10) / 10 : a;
				log({ kind: "bottle", amountML: amountML }, "Bottle of " + (oz ? a + " oz" : a + " mL") + " logged");
			};
			feed.append(b);
		});
		var none = el("button", "choice wash", "No amount");
		none.onclick = function () { log({ kind: "bottle" }, "Bottle logged"); };
		feed.append(none);

		var diaper = $("diaper-choices");
		[
			{ label: "Pee", pee: true, poop: false, html: glyph("pee"), cls: "tint", color: "var(--rain)" },
			{ label: "Poop", pee: false, poop: true, html: glyph("poop"), cls: "tint", color: "var(--bark)" },
			{ label: "Both", pee: true, poop: true, html: glyph("both", "var(--rain)", "var(--bark)"), cls: "wash" },
			{ label: "Dry", pee: false, poop: false, html: glyph("diaper", "var(--iris)"), cls: "wash" },
		].forEach(function (c) {
			var b = el("button", "choice " + c.cls);
			if (c.color) b.style.setProperty("--c", c.color);
			b.innerHTML = c.html;
			b.append(c.label);
			b.setAttribute("aria-label", "Log " + (c.label === "Dry" ? "a dry diaper" : c.label === "Both" ? "pee and poop" : c.label.toLowerCase()));
			b.onclick = function () { log({ kind: "diaper", pee: c.pee, poop: c.poop }, (c.label === "Dry" ? "Dry diaper" : c.label === "Both" ? "Pee and poop" : c.label) + " logged"); };
			diaper.append(b);
		});

		$("undo").onclick = undo;
		$("retry").onclick = function () { show("loading"); load(); };
		document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
		timer = setInterval(function () { if (!document.hidden) render(); }, 30000);
		setInterval(function () { if (!document.hidden) load(); }, 120000);
		load();
	}

	setUp();
})();
`;

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#111316" media="(prefers-color-scheme: dark)">
<title>Sprig</title>
<style>${CSS}</style>
</head>
<body>
<main>
	<div id="loading"><p class="empty">Loading…</p></div>
	<div id="content" hidden>
		<h1 id="name"></h1>
		<p class="sub" id="for"></p>
		<div class="strip" aria-live="polite">
			<div class="col" id="feed"></div>
			<div class="col" id="diaper"></div>
		</div>
		<hr class="hairline">
		<div class="tiles">
			<button class="tile solid-heather" id="log-feed" aria-expanded="false" aria-controls="feed-choices" aria-label="Log a bottle">Bottle</button>
			<button class="tile solid-iris" id="log-diaper" aria-expanded="false" aria-controls="diaper-choices" aria-label="Log a diaper">Diaper</button>
			<button class="tile solid-dusk" id="log-sleep" aria-expanded="false" aria-controls="sleep-choices">Sleep</button>
		</div>
		<div class="choices" id="feed-choices" role="group" aria-label="How much"><p class="prompt">A bottle, now. How much?</p></div>
		<div class="choices" id="diaper-choices" role="group" aria-label="What was in it"><p class="prompt">A diaper, now. What was in it?</p></div>
		<div class="choices" id="sleep-choices" role="group" aria-label="Asleep since"><p class="prompt">Asleep. How long ago did they fall asleep?</p></div>
		<hr class="hairline">
		<h2>Coming up</h2>
		<p class="sub" id="upcoming-sub"></p>
		<div id="upcoming"></div>
		<footer>What you log here goes straight to the baby's parents in Sprig, with your name on it.</footer>
	</div>
	<div id="gone" class="message" hidden>
		<h1>This link has ended</h1>
		<p>It was turned off or ran out. Ask the baby's parents for a new one.</p>
	</div>
	<div id="offline" class="message" hidden>
		<h1>Can't reach Sprig</h1>
		<p>Check the connection, then try again.</p>
		<button class="retry" id="retry">Try again</button>
	</div>
</main>
<div class="toast" id="toast" role="status" aria-live="polite"><span id="toast-text"></span><button id="undo">Undo</button></div>
<script>${SCRIPT.replace('__GLYPHS__', JSON.stringify(GLYPHS))}</script>
</body>
</html>
`;

/** The caregiver page's response. The token is in the address, so the page never sends a Referer and isn't indexed. */
export function caregiverPage(): Response {
  return new Response(HTML, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
