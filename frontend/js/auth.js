// ==========================================================
// auth.js: loaded on EVERY page
//  * builds the navigation (shows the logged-in user's name)
//  * login / register / logout
//  * small helpers every page uses: api(), esc(), money(), toast(),
//    openModal(), and renderPlan() which draws a room's floor plan
// ==========================================================

let currentUser = null;

// ---------- HELPERS ----------

// Makes text safe to put inside HTML (so a name like <script> can't run code)
function esc(text)
{
	return String(text === null || text === undefined ? "" : text)
		.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function money(amount)
{
	return Number(amount || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

// Calls our REST API and returns the JSON. Throws an Error with the server's message on failure.
async function api(url, method, data)
{
	let options = { method: method || "GET", headers: {}, credentials: "same-origin" };
	if (data !== undefined)
	{
		options.headers["Content-Type"] = "application/json";
		options.body = JSON.stringify(data);
	}
	let response = await fetch(url, options);
	let body = await response.json().catch(function() { return {}; });
	if (!response.ok)
	{
		let error = new Error(body.error || "Something went wrong.");
		error.status = response.status;
		throw error;
	}
	return body;
}

// Little message at the bottom of the screen
function toast(message, options)
{
	options = options || {};
	let area = document.querySelector(".toast-area");
	if (!area)
	{
		area = document.createElement("div");
		area.className = "toast-area";
		area.setAttribute("role", "status");
		area.setAttribute("aria-live", "polite");
		document.body.appendChild(area);
	}
	let box = document.createElement("div");
	box.className = "toast" + (options.error ? " error" : "");
	box.innerHTML = esc(message) + (options.link ? ` <a href="${esc(options.link.href)}">${esc(options.link.text)}</a>` : "");
	area.appendChild(box);
	setTimeout(function() { box.style.opacity = "0"; box.style.transition = "opacity 0.3s"; }, options.long ? 4500 : 2600);
	setTimeout(function() { box.remove(); }, options.long ? 4900 : 3000);
}

// Shown when a logged-out visitor tries to save, like, copy...
function loginToast(action)
{
	toast("Log in to " + action + ".", { link: { href: "/login.html?next=" + encodeURIComponent(location.pathname + location.search), text: "Log in" }, long: true });
}

// Opens a pop-up window. Returns { el, close }.
function openModal(innerHtml, options)
{
	options = options || {};
	let backdrop = document.createElement("div");
	backdrop.className = "modal-backdrop";
	backdrop.innerHTML = `<div class="modal ${options.wide ? "wide" : ""}" role="dialog" aria-modal="true">
		<button class="close" aria-label="Close">×</button>${innerHtml}</div>`;
	document.body.appendChild(backdrop);
	document.body.style.overflow = "hidden";

	let lastFocus = document.activeElement;
	function close()
	{
		backdrop.remove();
		document.body.style.overflow = "";
		document.removeEventListener("keydown", onKey);
		if (lastFocus) lastFocus.focus();
		if (options.onClose) options.onClose();
	}
	function onKey(e) { if (e.key === "Escape") close(); }

	backdrop.addEventListener("click", function(e) { if (e.target === backdrop) close(); });
	backdrop.querySelector(".close").addEventListener("click", close);
	document.addEventListener("keydown", onKey);

	let first = backdrop.querySelector("input, select, textarea, button:not(.close)");
	(first || backdrop.querySelector(".close")).focus();
	return { el: backdrop.querySelector(".modal"), close: close };
}

// A product picture that failed to load gets a soft placeholder instead
const PLACEHOLDER = "data:image/svg+xml," + encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" rx="24" fill="#ebe3d7"/><path d="M50 120h100v20H50zM60 90h80v30H60z" fill="#d6cab8"/><path d="M58 140v14M142 140v14" stroke="#c4b6a2" stroke-width="6"/></svg>');
document.addEventListener("error", function(e)
{
	if (e.target.tagName === "IMG" && !e.target.dataset.failed)
	{
		e.target.dataset.failed = "1";
		e.target.src = PLACEHOLDER;
	}
}, true);

// Bookmark icon for "save this product" (likes on rooms use ♥ instead)
const BOOKMARK = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';

// ==========================================================
// FLOOR PLAN
// The room is 500 cm wide and 350 cm deep. RoomPlanner Basics are drawn
// to their real size; DummyJSON product photos start at about 110 cm.
// ==========================================================
const ROOM_W = 500;
const BASIC_SIZES = {
	"sofa": 220, "armchair": 85, "bed": 165, "coffee-table": 90, "dining-table": 160, "desk": 120,
	"bookshelf": 160, "nightstand": 45, "media-console": 180, "rug": 240, "plant": 60, "floor-lamp": 50
};

// How wide a piece is, in % of the room width, before scaling
function baseWidth(item)
{
	let match = String(item.image_url || "").match(/\/assets\/basics\/([a-z-]+)\.svg$/);
	let cm = match && BASIC_SIZES[match[1]] ? BASIC_SIZES[match[1]] : 110;
	return cm / ROOM_W * 100;
}
function isPhoto(item) { return !/\/assets\/basics\//.test(String(item.image_url || "")); }

// One placed piece as HTML (used by previews and by the Studio)
function pieceHtml(item, extraAttrs)
{
	let width = baseWidth(item) * Number(item.scale || 1);
	return `<div class="piece ${isPhoto(item) ? "photo" : ""}" ${extraAttrs || ""}
		style="left:${Number(item.position_x)}%;top:${Number(item.position_y)}%;width:${width}%;--rot:${Number(item.rotation || 0)}deg;z-index:${Number(item.z_index || 1)}"
		title="${esc(item.product_name)}"><img src="${esc(item.image_url || PLACEHOLDER)}" alt="" draggable="false"></div>`;
}

// A read-only floor plan for a room: { floor, items: [...] }
function renderPlan(room)
{
	let floor = room.floor || "oak";
	return `<div class="plan floor-${esc(floor)}" role="img" aria-label="Floor plan with ${room.items.length} pieces">
		<div class="door-swing"></div>${room.items.map(function(i) { return pieceHtml(i); }).join("")}</div>`;
}

// Card for a room (Home, Styles, Showcase, My Spaces)
function roomCard(room, options)
{
	options = options || {};
	let href = options.href || `/showcase.html?id=${room.room_id}`;
	return `<a class="room-card" href="${href}">
		<div class="plan-box">${renderPlan(room)}</div>
		<div class="body">
			<div class="tags"><span class="tag">${esc(room.style)}</span>
				${options.showPrivacy ? (room.is_public ? '<span class="tag public">Public</span>' : '<span class="tag private">Private</span>') : ""}</div>
			<h3>${esc(room.room_name)}</h3>
			${room.description ? `<p class="desc">${esc(room.description)}</p>` : ""}
			<div class="meta">
				<span>${room.items.length} piece${room.items.length === 1 ? "" : "s"} · ${money(room.total)}</span>
				<span>${room.username ? "by " + esc(room.username) + " · " : ""}♥ ${room.likes || 0}</span>
			</div>
		</div>
	</a>`;
}

// ==========================================================
// NAVIGATION
// ==========================================================
async function loadNav()
{
	try { currentUser = (await api("/api/auth/me")).user; }
	catch (e) { currentUser = null; }

	let nav = document.getElementById("site-nav");
	if (!nav) return currentUser;

	let here = location.pathname.replace(/\.html$/, "");
	if (here === "/index" || here === "/showcase") here = "/";   // Discover covers the home page and room pages
	function link(href, text)
	{
		let active = here === href.replace(/\.html$/, "") ? ' class="active" aria-current="page"' : "";
		return `<a href="${href}"${active}>${text}</a>`;
	}

	// Navigation from the project plan: Discover · Shop · Styles · My Spaces · Studio · Profile / Log in
	let links = link("/", "Discover") + link("/browse.html", "Shop") + link("/styles.html", "Styles");
	let right;
	if (currentUser)
	{
		links += link("/myspaces", "My Spaces") + link("/studio", "Studio");
		right = `<a class="user-chip" href="/myspaces" title="Logged in as ${esc(currentUser.username)}">
				<span class="avatar">${esc(currentUser.username.charAt(0))}</span>
				<span class="user-name">${esc(currentUser.username)}</span></a>
			<button class="btn small outline" id="logout-btn">Log out</button>`;
	}
	else
	{
		right = `<a class="btn small outline" href="/login.html">Log in</a>
			<a class="btn small" href="/login.html?tab=register">Sign up</a>`;
	}

	nav.innerHTML = `<div class="wrap nav-inner">
		<a href="/" class="logo">roomplanner<span>.</span></a>
		<nav class="nav-links" aria-label="Main">${links}</nav>
		<div class="nav-user">${right}</div>
		<button class="btn icon outline menu-toggle" aria-label="Menu" aria-expanded="false">☰</button>
	</div>`;

	let toggle = nav.querySelector(".menu-toggle");
	toggle.addEventListener("click", function()
	{
		toggle.setAttribute("aria-expanded", nav.classList.toggle("open"));
	});

	let logout = document.getElementById("logout-btn");
	if (logout) logout.addEventListener("click", async function()
	{
		await api("/api/auth/logout", "POST");
		location.href = "/?loggedout=1";
	});

	return currentUser;
}

function footerHtml()
{
	return `<div class="wrap">
		<a href="/" class="logo">roomplanner<span>.</span></a>
		<span>Find inspiration. Make it yours. · CSC 4370 · Mariam Kerzazi</span>
		<span>Product data from <a href="https://dummyjson.com" target="_blank" rel="noopener">DummyJSON</a></span>
	</div>`;
}

// ==========================================================
// LOGIN / REGISTER PAGE
// ==========================================================
function setUpLoginPage()
{
	let params = new URLSearchParams(location.search);
	let next = params.get("next");
	if (!next || !next.startsWith("/") || next.startsWith("//")) next = "/myspaces";

	function showTab(tab)
	{
		document.querySelectorAll("[data-tab]").forEach(function(b)
		{
			let on = b.dataset.tab === tab;
			b.classList.toggle("active", on);
			b.setAttribute("aria-selected", on);
		});
		document.getElementById("login-form").hidden = tab !== "login";
		document.getElementById("register-form").hidden = tab !== "register";
		document.getElementById("auth-title").innerHTML = tab === "login" ? "Welcome <em>back</em>" : "Make it <em>yours</em>";
	}
	document.querySelectorAll("[data-tab]").forEach(function(b)
	{
		b.addEventListener("click", function() { showTab(b.dataset.tab); });
	});
	showTab(params.get("tab") === "register" ? "register" : "login");
	if (params.get("next")) document.getElementById("auth-note").textContent = "Please log in to see that page.";

	async function submit(form, url, data)
	{
		let error = form.querySelector(".form-error");
		let button = form.querySelector("button[type=submit]");
		error.textContent = "";
		button.disabled = true;
		try
		{
			await api(url, "POST", data);
			location.href = next;
		}
		catch (err) { error.textContent = err.message; button.disabled = false; }
	}

	document.getElementById("login-form").addEventListener("submit", function(e)
	{
		e.preventDefault();
		submit(this, "/api/auth/login", { username: this.username.value, password: this.password.value });
	});

	document.getElementById("register-form").addEventListener("submit", function(e)
	{
		e.preventDefault();
		if (this.password.value !== this.confirm.value)
		{
			this.querySelector(".form-error").textContent = "The passwords don't match.";
			return;
		}
		submit(this, "/api/auth/register", { username: this.username.value, email: this.email.value, password: this.password.value });
	});
}

// ---------- RUN ON EVERY PAGE ----------
const navReady = loadNav();
document.querySelectorAll(".site-footer").forEach(function(f) { f.innerHTML = footerHtml(); });
if (document.body.dataset.page === "login") setUpLoginPage();
if (new URLSearchParams(location.search).get("loggedout")) toast("You're logged out. See you soon!");
