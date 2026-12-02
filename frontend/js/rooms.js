// ==========================================================
// rooms.js: Home, Styles, Discover (showcase) and My Spaces,
// plus the create/edit room form used by My Spaces and the Studio
// ==========================================================

const STYLE_INFO = {
	"Soft minimalism": { blurb: "Calm neutrals, soft edges and room to breathe.", colors: ["#efe6d8", "#d9cbb5", "#b9a98f", "#8a9a7a"] },
	"Warm eclectic":   { blurb: "Terracotta, walnut and pieces with a story.", colors: ["#b5562f", "#8b5e3c", "#e3c9a8", "#5f6b4e"] },
	"Scandinavian":    { blurb: "Light oak, white walls and useful, simple design.", colors: ["#f6f1ea", "#e4cfae", "#c49a6c", "#9aa98a"] },
	"Japandi":         { blurb: "Low furniture, natural wood, quiet balance.", colors: ["#ebe3d7", "#c4b6a2", "#6b5a48", "#3d3833"] },
	"Mid-century":     { blurb: "Walnut, tapered legs and confident color.", colors: ["#8b5e3c", "#d39a3f", "#3f6b6b", "#e9dcc7"] },
	"Industrial":      { blurb: "Concrete, steel and worn leather.", colors: ["#d9d4cc", "#8a8580", "#3d3833", "#8b5232"] },
	"Bohemian":        { blurb: "Layered rugs, plants and handmade textures.", colors: ["#c0714f", "#e3c9a8", "#7f9a6c", "#b58a5a"] },
	"Coastal":         { blurb: "Sea-washed blues, linen and sandy tones.", colors: ["#f2ece0", "#cfe0e2", "#7fa3ad", "#c9b48e"] }
};

let roomOptions = null;   // { styles, floors } from the server
async function getRoomOptions()
{
	if (!roomOptions) roomOptions = await api("/api/rooms/options");
	return roomOptions;
}

// ---------- CREATE / UPDATE form (pop-up) ----------
// room = null to create a new room. onSaved(roomId) is called afterwards.
async function roomFormModal(room, onSaved)
{
	let options = await getRoomOptions();
	let editing = !!room;
	room = room || { room_name: "", description: "", style: options.styles[0], floor: "oak", is_public: false };

	let modal = openModal(`<h2>${editing ? "Edit <em>room</em>" : "New <em>room</em>"}</h2>
		<p class="muted" style="margin-bottom:22px">${editing ? "Change the details. The furniture stays where it is." : "Give it a name. You'll arrange the furniture next."}</p>
		<form id="room-form" novalidate>
			<div class="field"><label for="f-name">Room name</label>
				<input type="text" id="f-name" maxlength="100" required value="${esc(room.room_name)}" placeholder="e.g. Sunday Living Room"></div>
			<div class="field"><label for="f-desc">Description <span class="muted">(optional)</span></label>
				<textarea id="f-desc" maxlength="500" placeholder="What's the feeling you're going for?">${esc(room.description || "")}</textarea></div>
			<div class="field-row">
				<div class="field"><label for="f-style">Style</label><select id="f-style">${options.styles.map(function(s)
					{ return `<option ${s === room.style ? "selected" : ""}>${esc(s)}</option>`; }).join("")}</select></div>
				<div class="field"><label for="f-floor">Floor</label><select id="f-floor">${options.floors.map(function(f)
					{ return `<option value="${f}" ${f === room.floor ? "selected" : ""}>${f.charAt(0).toUpperCase() + f.slice(1)}</option>`; }).join("")}</select></div>
			</div>
			<label class="check" style="margin:4px 0 18px"><input type="checkbox" id="f-public" ${room.is_public ? "checked" : ""}>
				Publish this room so others can discover it</label>
			<p class="form-error" role="alert"></p>
			<div class="btn-row"><button type="submit" class="btn accent">${editing ? "Save changes" : "Create room"}</button>
				<button type="button" class="btn outline" data-cancel>Cancel</button></div>
		</form>`);

	modal.el.querySelector("[data-cancel]").addEventListener("click", modal.close);
	modal.el.querySelector("#room-form").addEventListener("submit", async function(e)
	{
		e.preventDefault();
		let error = this.querySelector(".form-error");
		let data = {
			room_name: this.querySelector("#f-name").value.trim(),
			description: this.querySelector("#f-desc").value.trim(),
			style: this.querySelector("#f-style").value,
			floor: this.querySelector("#f-floor").value,
			is_public: this.querySelector("#f-public").checked
		};
		if (!data.room_name) { error.textContent = "Give the room a name."; return; }
		try
		{
			let result = editing
				? await api("/api/rooms/" + room.room_id, "PUT", data)
				: await api("/api/rooms", "POST", data);
			modal.close();
			toast(result.message);
			if (onSaved) onSaved(editing ? room.room_id : result.room_id, data);
		}
		catch (err) { error.textContent = err.message; }
	});
}

// ==========================================================
// HOME
// ==========================================================
async function setUpHome()
{
	// "Trending" = the most-liked public rooms
	let [rooms, products] = await Promise.all([api("/api/rooms/public?sort=popular&limit=8"), api("/api/products")]);
	let user = await navReady;

	if (user)
	{
		document.getElementById("hero-cta").textContent = "Open the Studio";
		document.getElementById("hero-cta").href = "/studio";
		document.getElementById("band-cta").textContent = "Go to My Spaces";
		document.getElementById("band-cta").href = "/myspaces";
	}

	// Hero: the most-liked public room, with two of its pieces floating beside it
	let hero = rooms[0];
	let visual = document.getElementById("hero-visual");
	if (hero)
	{
		let photos = hero.items.filter(isPhoto);
		let chips = (photos.length >= 2 ? photos : hero.items).slice(0, 2);
		visual.innerHTML = `<a class="hero-frame" href="/showcase.html?id=${hero.room_id}">
				${renderPlan(hero)}
				<div class="caption"><h3>${esc(hero.room_name)}</h3><span>${esc(hero.style)} · by ${esc(hero.username)} · ♥ ${hero.likes}</span></div>
			</a>` + chips.map(function(item, i)
			{
				return `<div class="float-chip ${i ? "two" : "one"}"><img src="${esc(item.image_url)}" alt="">
					<div><strong>${esc(item.product_name)}</strong><span>${money(item.price)}</span></div></div>`;
			}).join("");
	}
	else visual.innerHTML = "";

	document.getElementById("hero-stats").innerHTML = `
		<div><strong>${rooms.length}</strong><span>shared rooms</span></div>
		<div><strong>${products.length}</strong><span>pieces to discover</span></div>
		<div><strong>${Object.keys(STYLE_INFO).length}</strong><span>styles</span></div>`;

	let featured = rooms.slice(hero && rooms.length > 3 ? 1 : 0).slice(0, 3);
	document.getElementById("featured-rooms").innerHTML = featured.length
		? featured.map(function(r) { return roomCard(r); }).join("")
		: `<div class="empty"><h3>No shared rooms yet</h3><p>Be the first to publish one.</p></div>`;

	// Prefer real product photos from DummyJSON for the "Discover pieces" row
	let photos = products.filter(isPhoto);
	document.getElementById("featured-products").innerHTML = (photos.length >= 4 ? photos : products).slice(0, 4).map(productCard).join("");
}

// ==========================================================
// STYLES
// ==========================================================
async function setUpStyles()
{
	let counts = await api("/api/rooms/styles");

	let grid = document.getElementById("style-grid");
	grid.innerHTML = counts.map(function(c)
	{
		let info = STYLE_INFO[c.style] || { blurb: "", colors: ["#ebe3d7"] };
		return `<button class="style-tile" role="tab" data-style="${esc(c.style)}">
			<div class="swatches">${info.colors.map(function(col) { return `<span style="background:${col}"></span>`; }).join("")}</div>
			<div class="txt"><h3>${esc(c.style)}</h3><p>${c.rooms} room${c.rooms === 1 ? "" : "s"}</p></div>
		</button>`;
	}).join("");

	async function pick(style)
	{
		history.replaceState(null, "", "/styles.html?style=" + encodeURIComponent(style));
		grid.querySelectorAll(".style-tile").forEach(function(t)
		{
			let on = t.dataset.style === style;
			t.classList.toggle("active", on);
			t.setAttribute("aria-selected", on);
		});

		// The style's public rooms AND its matching products, both from the database
		let [rooms, products] = await Promise.all([
			api("/api/rooms/public?style=" + encodeURIComponent(style)),
			api("/api/products?style=" + encodeURIComponent(style))
		]);
		let results = document.getElementById("style-results");
		results.hidden = false;
		document.getElementById("style-eyebrow").textContent = rooms.length + " shared room" + (rooms.length === 1 ? "" : "s");
		document.getElementById("style-title").innerHTML = esc(style);
		document.getElementById("style-blurb").textContent = (STYLE_INFO[style] || {}).blurb || "";
		document.getElementById("style-rooms").innerHTML = rooms.length
			? rooms.map(function(r) { return roomCard(r); }).join("")
			: `<div class="empty"><h3>No ${esc(style)} rooms yet</h3><p>Create one in the Studio and publish it.</p></div>`;

		document.getElementById("style-products").innerHTML = products.length
			? products.map(productCard).join("")
			: `<div class="empty"><p>No ${esc(style)} pieces in the catalog yet.</p></div>`;
		document.getElementById("shop-style").href = "/browse.html?style=" + encodeURIComponent(style);
	}

	grid.addEventListener("click", function(e)
	{
		let tile = e.target.closest("[data-style]");
		if (tile) pick(tile.dataset.style);
	});

	let wanted = new URLSearchParams(location.search).get("style");
	let first = counts.find(function(c) { return c.style === wanted; }) || counts.find(function(c) { return c.rooms > 0; }) || counts[0];
	if (first) pick(first.style);
}

// ==========================================================
// DISCOVER (showcase.html): gallery, or one room with ?id=
// ==========================================================
async function setUpShowcase()
{
	let id = new URLSearchParams(location.search).get("id");
	if (id) return showRoomDetail(id);

	let sort = "new";
	let timer = null;
	let options = await getRoomOptions();
	let styleSelect = document.getElementById("room-style");
	styleSelect.innerHTML += options.styles.map(function(s) { return `<option>${esc(s)}</option>`; }).join("");

	async function load()
	{
		let qs = new URLSearchParams({ q: document.getElementById("room-q").value, style: styleSelect.value, sort: sort });
		let rooms = await api("/api/rooms/public?" + qs);
		document.getElementById("rooms").innerHTML = rooms.length
			? rooms.map(function(r) { return roomCard(r); }).join("")
			: `<div class="empty"><h3>No rooms found</h3><p>Try another search or style.</p></div>`;
	}

	document.getElementById("room-q").addEventListener("input", function() { clearTimeout(timer); timer = setTimeout(load, 250); });
	styleSelect.addEventListener("change", load);
	document.querySelectorAll("[data-sort]").forEach(function(chip)
	{
		chip.addEventListener("click", function()
		{
			sort = chip.dataset.sort;
			document.querySelectorAll("[data-sort]").forEach(function(c) { c.classList.toggle("active", c === chip); });
			load();
		});
	});
	load();
}

async function showRoomDetail(id)
{
	document.getElementById("gallery").hidden = true;
	let box = document.getElementById("room-detail");
	box.hidden = false;

	let room;
	try { room = await api("/api/rooms/" + encodeURIComponent(id)); }
	catch (err)
	{
		box.innerHTML = `<div class="empty" style="margin-top:40px"><h3>Room not found</h3><p>It may be private or deleted. <a href="/showcase.html">Back to Discover</a></p></div>`;
		return;
	}
	await navReady;
	document.title = room.room_name + " · RoomPlanner";

	let ownerButtons = room.is_owner
		? `<a class="btn accent" href="/studio?room=${room.room_id}">Edit in Studio</a>`
		: `<button class="btn accent" id="copy-btn">Recreate in My Spaces</button>`;

	box.innerHTML = `<a class="back" href="/showcase.html">← All rooms</a>
		<div class="detail">
			<div class="plan-frame" id="detail-plan">${renderPlan(room)}</div>
			<div>
				<div class="tags"><span class="tag">${esc(room.style)}</span>
					${room.is_owner ? (room.is_public ? '<span class="tag public">Public</span>' : '<span class="tag private">Private · only you can see this</span>') : ""}</div>
				<h1>${esc(room.room_name)}</h1>
				<p class="by">by <strong>${esc(room.username)}</strong></p>
				${room.description ? `<p class="desc">${esc(room.description)}</p>` : ""}
				<div class="btn-row">
					${ownerButtons}
					${room.is_public ? `<button class="btn outline like-btn ${room.liked ? "liked" : ""}" id="like-btn" aria-pressed="${room.liked}">♥ <span>${room.likes}</span></button>` : ""}
				</div>
				<ul class="item-list" id="item-list">${room.items.map(function(i, n)
				{
					return `<li data-idx="${n}"><img src="${esc(i.image_url || PLACEHOLDER)}" alt="">
						<span class="name">${esc(i.product_name)}<small>${esc(i.retailer || "")}</small></span>
						<span class="p">${money(i.price)}</span>
						<a class="btn small outline" href="/browse.html?product=${i.product_id}" title="See it in the Shop">Shop</a>
						<button class="save-btn" data-save="${i.product_id}" style="position:static;width:32px;height:32px" aria-label="Save ${esc(i.product_name)}" title="Save">${BOOKMARK}</button></li>`;
				}).join("")}</ul>
				<div class="total-row"><span>Total</span><span>${money(room.total)}</span></div>
			</div>
		</div>`;

	// Hovering a piece in the list highlights it on the plan, and the other way round
	let pieces = box.querySelectorAll(".plan .piece");
	let rows = box.querySelectorAll("#item-list li");
	function highlight(n)
	{
		pieces.forEach(function(p, i) { p.classList.toggle("hl", i === n); });
		rows.forEach(function(r, i) { r.classList.toggle("hl", i === n); });
	}
	rows.forEach(function(row, n)
	{
		row.addEventListener("mouseenter", function() { highlight(n); });
		row.addEventListener("mouseleave", function() { highlight(-1); });
	});
	pieces.forEach(function(p, n)
	{
		p.addEventListener("mouseenter", function() { highlight(n); });
		p.addEventListener("mouseleave", function() { highlight(-1); });
	});

	// Mark the pieces this user already saved
	if (currentUser)
	{
		let saved = await api("/api/saved").catch(function() { return []; });
		saved.forEach(function(s)
		{
			box.querySelectorAll(`[data-save="${s.product_id}"]`).forEach(function(b) { b.classList.add("saved"); });
		});
	}

	let like = document.getElementById("like-btn");
	if (like) like.addEventListener("click", async function()
	{
		if (!currentUser) return loginToast("like rooms");
		let liked = like.classList.contains("liked");
		try
		{
			await api(`/api/rooms/${room.room_id}/like`, liked ? "DELETE" : "POST");
			like.classList.toggle("liked", !liked);
			like.setAttribute("aria-pressed", !liked);
			let count = like.querySelector("span");
			count.textContent = Number(count.textContent) + (liked ? -1 : 1);
		}
		catch (err) { toast(err.message, { error: true }); }
	});

	let copy = document.getElementById("copy-btn");
	if (copy) copy.addEventListener("click", async function()
	{
		if (!currentUser) return loginToast("recreate this room");
		try
		{
			let result = await api(`/api/rooms/${room.room_id}/copy`, "POST");
			toast("Copied to My Spaces.", { link: { href: "/studio?room=" + result.room_id, text: "Open in Studio" }, long: true });
		}
		catch (err) { toast(err.message, { error: true }); }
	});
}

// ==========================================================
// MY SPACES (protected)
// ==========================================================
async function setUpMySpaces()
{
	let user = await navReady;
	if (user) document.getElementById("greeting").innerHTML = `Hi, <em>${esc(user.username)}</em>`;

	let rooms = [], saved = [];

	function renderStats()
	{
		let likes = rooms.reduce(function(sum, r) { return sum + Number(r.likes || 0); }, 0);
		document.getElementById("stats").innerHTML = `
			<div class="stat"><strong>${rooms.length}</strong><span>rooms</span></div>
			<div class="stat"><strong>${rooms.filter(function(r) { return r.is_public; }).length}</strong><span>published</span></div>
			<div class="stat"><strong>${saved.length}</strong><span>saved pieces</span></div>
			<div class="stat"><strong>${likes}</strong><span>likes received</span></div>`;
	}

	// READ: my rooms
	async function loadRooms()
	{
		rooms = await api("/api/rooms");
		document.getElementById("my-rooms").innerHTML = rooms.length ? rooms.map(function(r)
		{
			return `<div class="space-card">
				${roomCard(r, { href: "/studio?room=" + r.room_id, showPrivacy: true })}
				<div class="actions">
					<a class="btn small" href="/studio?room=${r.room_id}">Open in Studio</a>
					<button class="btn small outline" data-edit="${r.room_id}">Edit details</button>
					<a class="btn small outline" href="/showcase.html?id=${r.room_id}">View</a>
					<button class="btn small danger" data-delete="${r.room_id}">Delete</button>
				</div>
			</div>`;
		}).join("") : `<div class="empty"><h3>No rooms yet</h3><p>Create your first room, then fill it with pieces in the Studio.</p>
			<button class="btn accent" style="margin-top:16px" data-new>+ New room</button></div>`;
		renderStats();
	}

	// READ: my saved products
	async function loadSaved()
	{
		saved = await api("/api/saved");
		saved.forEach(function(p) { p.saved = true; });
		document.getElementById("saved").innerHTML = saved.length
			? saved.map(productCard).join("")
			: `<div class="empty"><h3>Nothing saved yet</h3><p>Tap the bookmark on anything in the <a href="/browse.html">Shop</a>.</p></div>`;
		renderStats();
	}

	// CREATE
	function newRoom()
	{
		roomFormModal(null, function(roomId) { location.href = "/studio?room=" + roomId; });
	}
	document.getElementById("new-room").addEventListener("click", newRoom);

	document.getElementById("my-rooms").addEventListener("click", async function(e)
	{
		if (e.target.closest("[data-new]")) return newRoom();

		// UPDATE
		let edit = e.target.closest("[data-edit]");
		if (edit)
		{
			let room = rooms.find(function(r) { return r.room_id == edit.dataset.edit; });
			roomFormModal(room, loadRooms);
			return;
		}

		// DELETE (click twice to confirm)
		let del = e.target.closest("[data-delete]");
		if (del)
		{
			if (!del.classList.contains("confirm"))
			{
				del.classList.add("confirm");
				del.textContent = "Click again to delete";
				setTimeout(function() { del.classList.remove("confirm"); del.textContent = "Delete"; }, 3500);
				return;
			}
			try
			{
				let result = await api("/api/rooms/" + del.dataset.delete, "DELETE");
				toast(result.message);
				loadRooms();
			}
			catch (err) { toast(err.message, { error: true }); }
		}
	});

	// Un-saving a piece here removes its card (DELETE on saved_products)
	document.addEventListener("saved-changed", function(e) { if (!e.detail.saved) loadSaved(); });

	loadRooms();
	loadSaved();
}

// ---------- WHICH PAGE AM I ON? ----------
({
	home: setUpHome,
	styles: setUpStyles,
	showcase: setUpShowcase,
	myspaces: setUpMySpaces
}[document.body.dataset.page] || function() {})();
